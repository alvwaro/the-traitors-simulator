import { RivalryMove } from '@traitors/shared';
import { PhraseTone, SimulationEventKind } from '../enums';
import { AllianceBook } from './alliances';
import { surprises } from './chaos';
import { publicSuspicion, SimVote, voteScore } from './decisions';
import { pickLine } from './dialogue/lines';
import {
  CALM_ACCEPTED,
  CALM_REFUSED,
  CLASH_ATTACK,
  CLASH_REPLY,
  CLASH_STARE,
  DUEL_RIGHT,
  DUEL_UNFINISHED,
  DUEL_WRONG,
  EFFECT_HEARD,
  EFFECT_SOME,
  EFFECT_TURNED,
  EFFECT_WORSE,
  PLEDGE_RELEASED,
  REPLY_DEFENDED,
  REPLY_RIVAL,
  REPLY_SWAPPED_IN,
  REPLY_SWAPPED_OUT,
  REPLY_TARGETED,
  RIVALRY_CALL,
  RIVALRY_SWITCH,
  SAY_CALM,
  SAY_DECLARE,
  SAY_DEFEND_NAME,
  SAY_DEFEND_SELF,
  SAY_PRESSURE,
  SAY_SILENCE,
  SAY_SWAP,
  SAY_SWAP_SELF,
  SWAP_REFUSED,
  SWAP_TURNED,
} from './dialogue/rivalry';
import { idsFor } from './gossip';
import { breakWithAlly, credibility, HumanMemory, rememberAccused, rememberDefended } from './humanActions';
import { NarratedEvent } from './narration';
import { Feud } from './pacts';
import { RelationshipMatrix } from './RelationshipMatrix';
import { chance, clamp, Rng, softmaxPick } from './random';
import { boldTaste, heat, isTraitor, SimPlayer } from './traits';

/**
 * Rivalidade Mortal: numa mesa redonda, duas pessoas batem de frente e os votos da noite ficam entre os dois nomes.
 * A mesa fica sabendo quais são, nunca quem vai votar em quem. No modo Jogador, o embate abre a mesa e espera: antes
 * do voto, o usuário tenta mudar os nomes ou a opinião de quem está ouvindo.
 */
export interface Rivalry {
  day: number;
  /** Os dois nomes em que os votos vão cair (mudam se o jogador conseguir trocar um deles). */
  ids: [string, string];
  /** O que cada um disse no debate (pesa no voto): quem fala -> (alvo -> peso). */
  stances: Record<string, Record<string, number>>;
  /** Modo Jogador: pontos que as falas dele puseram (ou tiraram) no voto de cada um: quem vota -> (nome -> pontos). */
  sway: Record<string, Record<string, number>>;
  /** Modo Jogador: as falas que ele já usou nesta mesa. */
  used: RivalryMove[];
  /** Modo Jogador: em quem ele declarou o voto (e a mesa vai conferir). */
  declaredId?: string;
  /** Alguém acalmou a mesa: a briga não acabou, mas os votos voltam a ser livres. */
  calmed?: boolean;
  /** Os quadros já viraram: não há mais o que mudar. */
  voted?: boolean;
}

/** Onde a rivalidade fica guardada (a memória da temporada). */
export interface RivalryStore {
  rivalry?: Rivalry;
  feuds?: Feud[];
  human?: HumanMemory;
}

/** O embate desta noite, se os votos ainda são entre os dois nomes (os dois precisam estar no castelo). */
export function rivalryOf({ rivalry }: RivalryStore, day: number, activeIds: readonly string[]): Rivalry | undefined {
  return rivalry?.day === day && !rivalry.calmed && rivalry.ids.every((id) => activeIds.includes(id)) ? rivalry : undefined;
}

/** A mesa de hoje já abriu com um embate e ainda não votou: espera a palavra (ou o voto) do jogador. */
export function rivalryWaiting({ rivalry }: RivalryStore, day: number): Rivalry | undefined {
  return rivalry?.day === day && !rivalry.voted ? rivalry : undefined;
}

// ------------------------------------------------------------------ como começa

export interface ClashScene {
  rng: Rng;
  matrix: RelationshipMatrix;
  players: readonly SimPlayer[];
  day: number;
  store: RivalryStore;
  humanId?: string;
  /** O que cada um disse no debate. */
  stances: Record<string, Record<string, number>>;
}

/** Quanto menor, mais o sorteio fica com a dupla de maior tensão. */
const PAIR_TEMPERATURE = 12;
/** Quanto pesa, na escolha da dupla, quem já jurou o outro. */
const SWORN = 25;

/** Duas pessoas que podem bater de frente em público: aliados e parceiros de torre se protegem. */
const canClash = (matrix: RelationshipMatrix, a: SimPlayer, b: SimPlayer) => !matrix.isAllied(a.id, b.id) && !(isTraitor(a) && isTraitor(b));

/** O que `from` tem contra `to` nesta noite: ódio, desconfiança, promessa de vingança e o que acabou de dizer. */
function grievance({ matrix, store, humanId, stances }: ClashScene, from: SimPlayer, to: SimPlayer): number {
  // O que o jogador sente ninguém sabe: conta quem ele já acusou em público.
  if (from.id === humanId) return store.human?.accused?.includes(to.id) ? 45 : 15;
  const f = matrix.get(from.id, to.id);
  const sworn = store.feuds?.some((x) => x.aId === from.id && x.bId === to.id) ? SWORN : 0;
  return f.hatred * 0.5 + (100 - f.trust) * 0.25 + sworn + Math.max(0, stances[from.id]?.[to.id] ?? 0) * 0.5;
}

/**
 * Os dois nomes da noite: quem a mesa já olha torto e quem tem mais contra o outro. O primeiro é quem puxa a briga
 * (nunca o jogador: as falas dele são dele). Null quando ninguém pode brigar com ninguém.
 */
export function pickRivals(scene: ClashScene): [SimPlayer, SimPlayer] | null {
  const { rng, matrix, players, humanId } = scene;
  const pressure = publicSuspicion(matrix, players);
  const pairs = players.flatMap((a, i) => players.slice(i + 1).map((b): [SimPlayer, SimPlayer] => [a, b])).filter(([a, b]) => canClash(matrix, a, b));
  const pair = softmaxPick(
    rng,
    pairs,
    ([a, b]) => (pressure.get(a.id)! + pressure.get(b.id)!) / 2 + grievance(scene, a, b) + grievance(scene, b, a),
    PAIR_TEMPERATURE,
  );
  if (!pair) return null;
  const [a, b] = pair;
  const starts = a.id !== humanId && (b.id === humanId || grievance(scene, a, b) >= grievance(scene, b, a));
  return starts ? [a, b] : [b, a];
}

/** Uma linha do embate: os marcadores do texto viram jogadores na ordem em que aparecem, e quem está na cena sem ser citado vai junto. */
function line(rng: Rng, bank: readonly string[], cast: readonly SimPlayer[], tone: PhraseTone | null = null, kind: SimulationEventKind = SimulationEventKind.CLASH): NarratedEvent {
  const text = pickLine(rng, bank, 'TABLE');
  return { kind, tone, text, playerIds: idsFor(text, cast, cast.map((p) => p.id)) };
}

/** O embate toma conta da mesa: os dois batem boca e os nomes são ditos em voz alta. Fica guardado em `store`. */
export function startRivalry(scene: ClashScene): NarratedEvent[] {
  const { rng, matrix, players, day, store, humanId, stances } = scene;
  const pair = pickRivals(scene);
  if (!pair) return [];
  const [a, b] = pair;
  store.rivalry = { day, ids: [a.id, b.id], stances, sway: {}, used: [] };
  for (const [from, to] of [pair, [b, a]]) if (from.id !== humanId) matrix.adjust(from.id, to.id, { hatred: 8, liking: -6, trust: -6 }, heat(from));
  return [
    line(rng, CLASH_ATTACK, [a, b], PhraseTone.CONFLICT),
    b.id === humanId ? line(rng, CLASH_STARE, [b]) : line(rng, CLASH_REPLY, [b, a], PhraseTone.CONFLICT),
    line(rng, RIVALRY_CALL, [a, b], null, SimulationEventKind.RIVALRY),
    ...dropOldPlans(rng, store, players, humanId),
  ];
}

/** Com a mesa entre dois nomes, os votos combinados sobre outra pessoa perdem a validade (e quem combinou avisa o jogador). */
function dropOldPlans(rng: Rng, { rivalry, human: memory }: RivalryStore, players: readonly SimPlayer[], humanId?: string): NarratedEvent[] {
  if (!rivalry || !memory) return [];
  const stands = (targetId?: string) => !!targetId && rivalry.ids.includes(targetId);
  memory.invites = (memory.invites ?? []).filter((i) => i.kind !== 'VOTE' || i.day !== rivalry.day || stands(i.targetId));
  const pledge = memory.votePledge;
  if (pledge?.day !== rivalry.day || stands(pledge.targetId)) return [];
  delete memory.votePledge;
  const [leader, human, target] = [pledge.leaderId, humanId, pledge.targetId].map((id) => players.find((p) => p.id === id));
  return leader && human && target ? [{ ...line(rng, PLEDGE_RELEASED, [leader, human, target], PhraseTone.STRATEGY), isPrivate: true }] : [];
}

// ------------------------------------------------------------------ o que o jogador diz

export interface RivalryPlay {
  rng: Rng;
  matrix: RelationshipMatrix;
  alliances: AllianceBook;
  /** Precisa ter a rivalidade de hoje. */
  store: RivalryStore & { rivalry: Rivalry; human: HumanMemory };
  human: SimPlayer;
  /** Quem está à mesa (com o jogador). */
  active: readonly SimPlayer[];
  move: RivalryMove;
  /** Um dos dois nomes: o alvo da fala (na troca, quem sai da mira). */
  target?: SimPlayer;
  /** Troca: quem entra no lugar. */
  swap?: SimPlayer;
  chaos?: number;
}

/** Quanto uma fala pesa no voto de quem ouve: um tanto fixo e um tanto pelo quanto a pessoa acredita no jogador. */
interface Weight {
  base: number;
  belief: number;
}

const DECLARE_WEIGHT: Weight = { base: 1, belief: 4 };
const PRESSURE_WEIGHT: Weight = { base: 1, belief: 8 };
const DEFENSE_WEIGHT: Weight = { base: 1, belief: 7 };
const SELF_DEFENSE_WEIGHT: Weight = { base: 1, belief: 6 };
/** Abaixo disto, quem ouve não acredita no jogador e pende para o lado contrário. */
const DOUBT = 0.3;
const DISBELIEF = 15;

/** Uma fala do jogador no meio do embate: muda os nomes, o voto de quem ouve e o que sentem por ele(a). */
export function playRivalry(play: RivalryPlay): NarratedEvent[] {
  const speech = new Speech(play);
  MOVES[play.move](speech);
  play.store.rivalry.used.push(play.move);
  return speech.events;
}

/** Tudo que uma fala precisa: quem ouve, quanto cada um acredita nela e em que nome cada um está pensando. */
class Speech {
  readonly events: NarratedEvent[] = [];
  /** Quem decide a noite: todos à mesa, menos o jogador e os dois nomes (os rivais sempre votam um no outro). */
  readonly voters: SimPlayer[];
  /** Com loucura, a fala pode sair pela culatra. */
  private readonly backfires: boolean;

  constructor(readonly play: RivalryPlay) {
    const { rng, human, active, store, chaos = 0 } = play;
    this.voters = active.filter((p) => p.id !== human.id && !store.rivalry.ids.includes(p.id));
    this.backfires = surprises(rng, chaos * 0.6);
  }

  /** Quanto a mesa, em média, acredita no jogador. */
  get standing(): number {
    return this.voters.reduce((sum, p) => sum + this.belief(p), 0) / Math.max(1, this.voters.length);
  }

  /** O outro nome do embate. */
  rivalOf(target: SimPlayer): SimPlayer {
    const { rivalry } = this.play.store;
    return this.play.active.find((p) => p.id === rivalry.ids.find((id) => id !== target.id))!;
  }

  say(bank: readonly string[], cast: readonly SimPlayer[], tone: PhraseTone | null = null): void {
    this.events.push(line(this.play.rng, bank, cast, tone));
  }

  /** A mesa aceita? (Com loucura, às vezes é cara ou coroa.) */
  persuades(odds: number): boolean {
    const { rng, chaos = 0 } = this.play;
    return chance(rng, surprises(rng, chaos) ? 0.5 : odds);
  }

  /**
   * Empurra a mesa para votar em `about` (sign 1) ou para poupá-lo(a) (-1), e diz como ela ficou. Quem não acredita
   * no jogador faz o contrário; quem gosta muito de `about` resiste ao ataque e quem odeia resiste à defesa.
   */
  sway(about: SimPlayer, sign: 1 | -1, { base, belief }: Weight): void {
    const { matrix, store, human } = this.play;
    const before = this.leanings();
    for (const voter of this.voters) {
      if (isTraitor(voter) && isTraitor(about)) continue;
      const c = this.belief(voter);
      const f = matrix.get(voter.id, about.id);
      const resists = sign > 0 ? f.allied || f.liking >= 70 : f.hatred >= 60;
      const moved = c >= DOUBT ? base + belief * c : (c - DOUBT) * DISBELIEF;
      const points = sign * (this.backfires ? -moved : moved) * (resists ? 0.5 : 1);
      const mine = (store.rivalry.sway[voter.id] ??= {});
      mine[about.id] = Math.round((mine[about.id] ?? 0) + points);
      // Parte do que foi dito fica para os próximos dias.
      matrix.adjust(voter.id, about.id, { trust: -points * 0.25 });
    }
    this.say(this.reactionTo(before, about, sign), [human]);
  }

  /** Amigos e inimigos de quem foi atacado (-1) ou defendido (1) reagem ao jogador; quem gosta de gente brava aprova o ataque. */
  stir(about: SimPlayer, sign: 1 | -1, strength = 1): void {
    const { matrix, human } = this.play;
    for (const p of this.voters) {
      const f = matrix.get(p.id, about.id);
      if (f.liking >= 65 || f.allied) matrix.adjust(p.id, human.id, sign < 0 ? { trust: -6, liking: -6 } : { trust: 3, liking: 5 }, strength);
      else if (f.hatred >= 55) matrix.adjust(p.id, human.id, sign < 0 ? { trust: 3, liking: 4 } : { trust: -4, liking: -4 }, strength);
      if (sign < 0) matrix.adjust(p.id, human.id, { liking: boldTaste(p) * 3 }, strength);
    }
  }

  /** Troca um dos nomes: `out` sai da mira e `entering` fica no lugar. */
  replace(out: SimPlayer, entering: SimPlayer): void {
    const { rng, store, active, human } = this.play;
    const { rivalry } = store;
    const stays = this.rivalOf(out);
    rivalry.ids = [entering.id, stays.id];
    // Quem tinha declarado o voto em quem saiu fica livre da palavra.
    if (rivalry.declaredId === out.id) delete rivalry.declaredId;
    this.events.push(line(rng, RIVALRY_SWITCH, [entering, stays], null, SimulationEventKind.RIVALRY), ...dropOldPlans(rng, store, active, human.id));
  }

  private belief(listener: SimPlayer): number {
    const { matrix, human, store } = this.play;
    return credibility(matrix, human, listener, store.human);
  }

  /** O nome que cada um escreveria agora. */
  private leanings(): Map<string, string> {
    const { matrix, active, store } = this.play;
    const { ids, stances, sway } = store.rivalry;
    const names = ids.map((id) => active.find((p) => p.id === id)!);
    const pressure = publicSuspicion(matrix, active);
    return new Map(
      this.voters.map((voter) => {
        const score = (p: SimPlayer) => voteScore(matrix, voter, p, pressure) + (stances[voter.id]?.[p.id] ?? 0) + (sway[voter.id]?.[p.id] ?? 0);
        return [voter.id, score(names[0]) >= score(names[1]) ? ids[0] : ids[1]];
      }),
    );
  }

  /** O que dá para perceber na mesa, sem dizer quem mudou nem para qual lado: quantos mudaram de ideia. */
  private reactionTo(before: ReadonlyMap<string, string>, about: SimPlayer, sign: 1 | -1): readonly string[] {
    const changed = [...this.leanings()].filter(([id, name]) => before.get(id) !== name);
    const won = changed.filter(([, name]) => (name === about.id) === sign > 0).length;
    if (won < changed.length - won || (!won && (this.backfires || this.standing < DOUBT))) return EFFECT_WORSE;
    if (won >= Math.max(2, this.voters.length / 4)) return EFFECT_TURNED;
    return won ? EFFECT_SOME : EFFECT_HEARD;
  }
}

/** Command: o que cada fala faz. */
const MOVES: Record<RivalryMove, (speech: Speech) => void> = {
  DECLARE: (speech) => {
    const { store, target } = speech.play;
    store.rivalry.declaredId = target!.id;
    attack(speech, SAY_DECLARE, DECLARE_WEIGHT, 0.7);
  },
  PRESSURE: (speech) => attack(speech, SAY_PRESSURE, PRESSURE_WEIGHT, 1),
  DEFEND: defend,
  SWAP: swapNames,
  CALM: calm,
  SILENCE: (speech) => {
    const { store, human } = speech.play;
    if (!store.rivalry.used.length) speech.say(SAY_SILENCE, [human]);
  },
};

/** Falar contra um dos nomes (declarando o voto ou puxando a mesa): o outro respira, o alvo não esquece. */
function attack(speech: Speech, bank: readonly string[], weight: Weight, strength: number): void {
  const { matrix, alliances, human, target, store } = speech.play;
  const other = speech.rivalOf(target!);
  breakWithAlly(matrix, alliances, human, target!);
  rememberAccused(store.human, target!.id);
  matrix.adjust(target!.id, human.id, { trust: -12, hatred: 14 }, heat(target!) * strength);
  matrix.adjust(human.id, target!.id, { trust: -12 });
  if (other.id !== human.id) matrix.adjust(other.id, human.id, { liking: 8, trust: 6 }, strength);
  speech.stir(target!, -1, strength);
  speech.say(bank, [human, target!], PhraseTone.ACCUSATION);
  speech.say(REPLY_TARGETED, [target!, human], PhraseTone.CONFLICT);
  speech.sway(target!, 1, weight);
}

/** Defender um dos nomes, ou a si mesmo(a) quando o nome é o do jogador. */
function defend(speech: Speech): void {
  const { rng, matrix, human, target, store } = speech.play;
  const rival = speech.rivalOf(target!);
  matrix.adjust(rival.id, human.id, { trust: -6, hatred: 7 }, heat(rival));
  if (target!.id === human.id) {
    speech.say(SAY_DEFEND_SELF, [human, rival], PhraseTone.DEFENSE);
    speech.say(REPLY_RIVAL, [rival, human], PhraseTone.CONFLICT);
    speech.sway(human, -1, SELF_DEFENSE_WEIGHT);
    return;
  }
  rememberDefended(store.human, target!.id);
  matrix.adjust(target!.id, human.id, { liking: 10, trust: 10 });
  matrix.adjust(human.id, target!.id, { trust: 8 });
  speech.stir(target!, 1);
  speech.say(SAY_DEFEND_NAME, [human, target!, rival], PhraseTone.DEFENSE);
  if (chance(rng, 0.5)) speech.say(REPLY_DEFENDED, [target!, human], PhraseTone.FRIENDLY);
  else speech.say(REPLY_RIVAL, [rival, human], PhraseTone.CONFLICT);
  speech.sway(target!, -1, DEFENSE_WEIGHT);
}

/**
 * Tirar um nome e pôr outro: pesa o quanto a mesa acredita no jogador e qual dos dois ela acha mais suspeito. Quem
 * tenta salvar a própria pele convence menos. Se ninguém comprar a ideia, o nome que entra pode ser o do jogador.
 */
function swapNames(speech: Speech): void {
  const { rng, matrix, alliances, human, target, swap, store, active } = speech.play;
  const [out, entering] = [target!, swap!];
  const own = out.id === human.id;
  const pressure = publicSuspicion(matrix, active);
  const odds = clamp(0.2 + 0.6 * speech.standing + (pressure.get(entering.id)! - pressure.get(out.id)!) / 80 - (own ? 0.1 : 0), 0.08, 0.85);
  const risk = own || store.rivalry.ids.includes(human.id) ? 0 : clamp(0.4 - 0.6 * speech.standing, 0, 0.35);

  breakWithAlly(matrix, alliances, human, entering);
  rememberAccused(store.human, entering.id);
  matrix.adjust(human.id, entering.id, { trust: -12 });
  speech.stir(entering, -1, 0.8);
  if (own) speech.say(SAY_SWAP_SELF, [human, entering], PhraseTone.ACCUSATION);
  else {
    rememberDefended(store.human, out.id);
    speech.say(SAY_SWAP, [human, out, entering], PhraseTone.ACCUSATION);
  }

  if (speech.persuades(odds)) {
    matrix.adjust(entering.id, human.id, { trust: -14, hatred: 18 }, heat(entering));
    speech.say(REPLY_SWAPPED_IN, [entering, human], PhraseTone.CONFLICT);
    if (!own) {
      matrix.adjust(out.id, human.id, { liking: 12, trust: 12 });
      speech.say(REPLY_SWAPPED_OUT, [out, human], PhraseTone.FRIENDLY);
    }
    speech.replace(out, entering);
    return;
  }
  matrix.adjust(entering.id, human.id, { trust: -8, hatred: 9 }, heat(entering));
  for (const p of speech.voters) matrix.adjust(p.id, human.id, { trust: -2 });
  if (chance(rng, risk)) {
    speech.say(SWAP_TURNED, [human, out], PhraseTone.SUSPICION);
    speech.replace(out, human);
  } else speech.say(SWAP_REFUSED, [entering, human], PhraseTone.HUMOR);
}

/** Pedir calma: se a mesa ouvir, os votos voltam a ser livres (e a palavra de quem declarou o voto perde a validade). */
function calm(speech: Speech): void {
  const { matrix, human, store, active } = speech.play;
  const { rivalry } = store;
  const names = rivalry.ids.map((id) => active.find((p) => p.id === id)!);
  speech.say(SAY_CALM, [human], PhraseTone.EMOTION);
  if (speech.persuades(clamp(0.1 + 0.6 * speech.standing + (human.traits.sociability - 50) / 250, 0.05, 0.75))) {
    rivalry.calmed = true;
    delete rivalry.declaredId;
    for (const p of speech.voters) matrix.adjust(p.id, human.id, { liking: 2 });
    speech.say(CALM_ACCEPTED, [human]);
    return;
  }
  for (const p of names) matrix.adjust(p.id, human.id, { liking: -3 });
  speech.say(CALM_REFUSED, [...names, human]);
}

// ------------------------------------------------------------------ como termina

export interface RivalryEnding {
  rng: Rng;
  matrix: RelationshipMatrix;
  /** Quem continua no castelo depois dos votos. */
  active: readonly SimPlayer[];
  store: RivalryStore;
  humanId?: string;
  /** Quem foi banido(a), com o papel à vista de todos (null: ninguém saiu ou o papel ficou em segredo). */
  revealed: SimPlayer | null;
  /** O perdão salvou um dos dois. */
  pardoned: boolean;
}

/**
 * Depois da revelação, o embate cobra a conta de quem ficou: se saiu um(a) Traidor(a), a mesa confia mais em quem
 * bateu de frente; se saiu um Fiel, é esse rosto que todos passam a olhar. Com o perdão, a briga vira inimizade.
 */
export function endRivalry({ rng, matrix, active, store, humanId, revealed, pardoned }: RivalryEnding): NarratedEvent[] {
  const { ids, day } = store.rivalry!;
  const still = ids.map((id) => active.find((p) => p.id === id)).filter((p): p is SimPlayer => !!p);
  const end = (bank: readonly string[], cast: readonly SimPlayer[]) => [line(rng, bank, cast, null, SimulationEventKind.NARRATION)];
  if (pardoned && still.length === 2) {
    const [a, b] = still;
    const feuds = store.feuds ?? [];
    const sworn = ([x, y]: SimPlayer[]) => x.id === humanId || feuds.some((f) => f.aId === x.id && f.bId === y.id);
    store.feuds = [...feuds, ...[[a, b], [b, a]].filter((pair) => !sworn(pair)).map(([x, y]) => ({ aId: x.id, bId: y.id, day }))];
    return end(DUEL_UNFINISHED, still);
  }
  const [winner] = still;
  if (!winner || !revealed || !ids.includes(revealed.id)) return [];
  const right = isTraitor(revealed);
  for (const p of active) if (p.id !== winner.id && !isTraitor(p)) matrix.adjust(p.id, winner.id, { trust: right ? 6 : -6 });
  return end(right ? DUEL_RIGHT : DUEL_WRONG, [winner, revealed]);
}

/** Quem declara um voto e escreve outro nome (na votação ou na revotação) perde a confiança da mesa inteira; quem cumpre ganha um pouco dela. */
export function settleDeclaration(
  { matrix, active, store, humanId }: Pick<RivalryEnding, 'matrix' | 'active' | 'store' | 'humanId'>,
  votes: readonly SimVote[],
): NarratedEvent[] {
  const declaredId = store.rivalry?.declaredId;
  const written = votes.filter((v) => v.voterId === humanId).map((v) => v.targetId);
  // Se foi o próprio jogador que saiu, não há mais o que cobrar dele.
  if (!declaredId || !written.length || !active.some((p) => p.id === humanId)) return [];
  const other = written.find((id) => id !== declaredId);
  for (const p of active) if (p.id !== humanId) matrix.adjust(p.id, humanId!, { trust: other ? -8 : 2 });
  if (!other) return [];
  return [
    {
      kind: SimulationEventKind.BETRAYAL,
      tone: PhraseTone.CONFLICT,
      text: '{user} tinha declarado o voto em {user1} e escreveu o nome de {user2}. A mesa inteira viu.',
      playerIds: [humanId!, declaredId, other],
    },
  ];
}
