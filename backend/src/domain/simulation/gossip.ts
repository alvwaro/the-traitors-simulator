import { castleRoom, RoomId, userSlots } from '@traitors/shared';
import { GamePhase, PhraseTone, SimulationEventKind } from '../enums';
import { NarratedEvent } from './narration';
import { RelationshipMatrix } from './RelationshipMatrix';
import { chance, clamp, pickOne, Rng, shuffle } from './random';
import { peopleIn, RoomPlacement } from './rooms';
import { isTraitor, SimPlayer } from './traits';

/**
 * Fofoca: o que alguém disse de outra pessoa, onde e para quem. Nada é inventado: cada fala nasce do que o
 * personagem sente de verdade (ou da ameaça real que um traidor enxerga), e só se espalha por quem ouviu e
 * gosta mais de quem foi citado do que de quem falou. Com os cômodos, o que se diz num cômodo não chega aos
 * outros na hora: só depois, de boca em boca.
 */
export type RumorKind = 'ACCUSE' | 'SUSPECT' | 'INSULT' | 'DEFEND' | 'PRAISE' | 'VOTE';

export interface Rumor {
  id: number;
  day: number;
  phase: GamePhase;
  /** Onde foi dito (com os cômodos do castelo). */
  room?: RoomId;
  speakerId: string;
  aboutId: string;
  kind: RumorKind;
  /** Quem ouviu na hora (sem contar quem falou). */
  witnessIds: string[];
  /** Quem já sabe (ouviu na hora ou ficou sabendo depois). */
  knownBy: string[];
}

export interface GossipStore {
  rumors?: Rumor[];
}

/** Até quantos dias uma fofoca ainda rende conversa. */
const RUMOR_DAYS = 2;
/** Quantas fofocas ficam guardadas na temporada. */
const KEEP = 80;

const NEGATIVE: readonly RumorKind[] = ['ACCUSE', 'SUSPECT', 'INSULT', 'VOTE'];
export const isNegative = (kind: RumorKind): boolean => NEGATIVE.includes(kind);

/** Onde foi dito, numa frase: "na cozinha", "no café da manhã"... */
export function whereSaid(rumor: Pick<Rumor, 'room' | 'phase'>): string {
  if (rumor.room) return castleRoom(rumor.room).at;
  switch (rumor.phase) {
    case GamePhase.ARRIVAL:
      return 'na chegada';
    case GamePhase.BREAKFAST:
      return 'no café da manhã';
    case GamePhase.MISSION:
      return 'na missão';
    case GamePhase.ROUND_TABLE:
      return 'antes da mesa redonda';
    default:
      return 'pelo castelo';
  }
}

/** O informante contando ao jogador o que disseram dele(a). */
const TOLD_YOU: Record<RumorKind, string> = {
  ACCUSE: 'Disse que você é Traidor(a).',
  SUSPECT: 'Disse que não confia em você.',
  INSULT: 'Falou muito mal de você.',
  DEFEND: 'Mas te defendeu, viu?',
  PRAISE: 'Só elogios, pode ficar tranquilo(a).',
  VOTE: 'Está juntando gente para votar em você.',
};

/** O que o jogador pega ao entrar num cômodo ({user} fala, {user1} ouve, {user2} é o citado). */
const CAUGHT: Record<RumorKind, { you: string; other: string }> = {
  ACCUSE: { you: 'dizendo a {user1} que você é Traidor(a)', other: 'dizendo a {user1} que {user2} é Traidor(a)' },
  SUSPECT: { you: 'dizendo a {user1} que não confia em você', other: 'dizendo a {user1} que não confia em {user2}' },
  INSULT: { you: 'falando mal de você para {user1}', other: 'falando mal de {user2} para {user1}' },
  DEFEND: { you: 'defendendo você para {user1}', other: 'defendendo {user2} para {user1}' },
  PRAISE: { you: 'elogiando você para {user1}', other: 'elogiando {user2} para {user1}' },
  VOTE: { you: 'combinando com {user1} de votar em você', other: 'combinando com {user1} de votar em {user2}' },
};

/** Para quem assiste: o que foi dito num cômodo longe do jogador. */
const SAID: Record<RumorKind, string> = {
  ACCUSE: '{user} disse a {user1} que {user2} é Traidor(a)',
  SUSPECT: '{user} disse a {user1} que não confia em {user2}',
  INSULT: '{user} falou mal de {user2} para {user1}',
  DEFEND: '{user} defendeu {user2} para {user1}',
  PRAISE: '{user} elogiou {user2} para {user1}',
  VOTE: '{user} chamou {user1} para votar em {user2}',
};

/**
 * Os ids de um acontecimento na ordem em que os marcadores aparecem no texto ({user2} pode vir antes de {user1}):
 * `cast[0]` é {user}, `cast[1]` é {user1}... `extra`: quem está na conversa sem ser citado (o jogador).
 */
export function idsFor(text: string, cast: readonly { id: string }[], extra: readonly string[] = []): string[] {
  const ids = userSlots(text).map((t) => cast[Number(t.replace(/\D/g, '') || 0)].id);
  for (const id of extra) if (!ids.includes(id)) ids.push(id);
  return ids;
}

/** Guarda uma fofoca nova (as mais antigas saem). */
export function recordRumor(store: GossipStore, rumor: Omit<Rumor, 'id'>): Rumor {
  const list = store.rumors ?? [];
  const saved = { ...rumor, id: Math.max(0, ...list.map((r) => r.id)) + 1 };
  store.rumors = [...list, saved].slice(-KEEP);
  return saved;
}

/**
 * O que um personagem diria agora, de alguém da lista, se tiver algo forte a dizer:
 *  - fiel: de quem desconfia (acusa ou diz que não confia), de quem odeia (fala mal) ou de quem gosta muito (elogia);
 *  - traidor: acusa o fiel que mais desconfia dele (a ameaça real) e nunca entrega um parceiro.
 */
export function statementOf(matrix: RelationshipMatrix, speaker: SimPlayer, candidates: readonly SimPlayer[]): { about: SimPlayer; kind: RumorKind; weight: number } | null {
  let best: { about: SimPlayer; kind: RumorKind; weight: number } | null = null;
  const consider = (about: SimPlayer, kind: RumorKind, weight: number) => {
    if (weight >= 58 && (!best || weight > best.weight)) best = { about, kind, weight };
  };
  for (const about of candidates) {
    if (about.id === speaker.id) continue;
    const f = matrix.get(speaker.id, about.id);
    if (isTraitor(speaker)) {
      if (isTraitor(about)) continue;
      const threat = matrix.suspicion(about.id, speaker.id);
      consider(about, threat >= 70 ? 'ACCUSE' : 'SUSPECT', threat - 2);
      if (f.hatred >= 65) consider(about, 'INSULT', f.hatred);
      continue;
    }
    if (f.hatred >= 65) consider(about, 'INSULT', f.hatred);
    if (f.trust <= 30) consider(about, 'ACCUSE', 100 - f.trust);
    else if (f.trust <= 42) consider(about, 'SUSPECT', 95 - f.trust);
    if (f.liking >= 80 && f.trust >= 65) consider(about, 'PRAISE', f.liking - 20);
  }
  return best;
}

/**
 * Quem ouviu muda o que pensa do citado, na medida em que confia em quem falou; o citado, se estava ali,
 * muda o que pensa de quem falou.
 */
export function hearStatement(matrix: RelationshipMatrix, speaker: SimPlayer, about: SimPlayer, kind: RumorKind, listeners: readonly SimPlayer[]): void {
  const sign = isNegative(kind) ? -1 : 1;
  for (const l of listeners) {
    if (l.id === speaker.id) continue;
    if (l.id === about.id) {
      matrix.adjust(about.id, speaker.id, sign < 0 ? { trust: -8, hatred: 8, liking: -4 } : { liking: 6, trust: 4 });
      continue;
    }
    // Traidor não acredita no que dizem de um parceiro.
    if (isTraitor(l) && isTraitor(about) && sign < 0) continue;
    const credibility = clamp(matrix.get(l.id, speaker.id).trust / 100, 0.1, 1);
    matrix.adjust(l.id, about.id, { trust: sign * (2 + 5 * credibility) });
  }
}

export interface ChatterInput {
  rng: Rng;
  matrix: RelationshipMatrix;
  store: GossipStore;
  placement: RoomPlacement;
  /** Quem está no castelo (sem o jogador). */
  npcs: readonly SimPlayer[];
  human?: SimPlayer;
  /** Onde o jogador ficou (ali ele teria ouvido; essas conversas foram as dele). */
  humanRoom?: RoomId;
}

/**
 * O que se falou nos cômodos longe do jogador neste momento: em cada cômodo com duas ou mais pessoas,
 * quem tem algo forte a dizer diz (uma fala; duas nos cômodos cheios). Quem ouviu muda de opinião e a fala
 * vira fofoca. Para quem assiste, a narrativa conta (menos o que falaram do jogador: isso ele só descobre
 * de boca em boca).
 */
export function roomChatter({ rng, matrix, store, placement, npcs, human, humanRoom }: ChatterInput): NarratedEvent[] {
  const events: NarratedEvent[] = [];
  const everyone = human ? [...npcs, human] : npcs;
  for (const room of placement.open) {
    if (room === humanRoom) continue;
    const inside = peopleIn(placement, room)
      .map((id) => npcs.find((p) => p.id === id))
      .filter((p): p is SimPlayer => !!p);
    if (inside.length < 2) continue;
    const talks = inside.length >= 5 ? 2 : 1;
    let said = 0;
    for (const speaker of shuffle(rng, inside)) {
      if (said >= talks) break;
      const listeners = inside.filter((p) => p.id !== speaker.id);
      // Fofoca é sobre quem não está no cômodo (inclusive o jogador).
      const st = statementOf(matrix, speaker, everyone.filter((p) => !inside.includes(p)));
      if (!st || !chance(rng, 0.75)) continue;
      said++;
      hearStatement(matrix, speaker, st.about, st.kind, listeners);
      const witnesses = listeners.filter((p) => p.id !== st.about.id);
      recordRumor(store, {
        day: placement.day,
        phase: placement.phase,
        room,
        speakerId: speaker.id,
        aboutId: st.about.id,
        kind: st.kind,
        witnessIds: witnesses.map((p) => p.id),
        knownBy: [speaker.id, ...listeners.map((p) => p.id)],
      });
      const listener = witnesses[0] ?? listeners[0];
      if (st.about.id !== human?.id && listener && listener.id !== st.about.id) {
        const text = `${capitalize(castleRoom(room).at)}, ${SAID[st.kind]}.`;
        events.push({
          kind: SimulationEventKind.NARRATION,
          tone: isNegative(st.kind) ? PhraseTone.SUSPICION : PhraseTone.FRIENDLY,
          text,
          playerIds: idsFor(text, [speaker, listener, st.about]),
          isPrivate: true,
        });
      }
    }
  }
  return events;
}

/**
 * Ao entrar num cômodo, o jogador pode pegar uma conversa no meio: alguém dizendo a outro o que pensa de
 * alguém (até dele). Ele vira testemunha; quem ouvia muda de opinião como em qualquer conversa.
 */
export function overhear(rng: Rng, matrix: RelationshipMatrix, store: GossipStore, inside: readonly SimPlayer[], everyone: readonly SimPlayer[], human: SimPlayer, where: { day: number; phase: GamePhase; room: RoomId }): NarratedEvent | null {
  if (inside.length < 2 || !chance(rng, 0.55)) return null;
  for (const speaker of shuffle(rng, inside)) {
    const listener = pickOne(rng, inside.filter((p) => p.id !== speaker.id))!;
    // Falam de quem não está ali, ou do próprio jogador, que acaba de entrar.
    const st = statementOf(matrix, speaker, everyone.filter((p) => p.id === human.id || !inside.includes(p)));
    if (!st) continue;
    hearStatement(matrix, speaker, st.about, st.kind, inside.filter((p) => p.id !== speaker.id));
    recordRumor(store, {
      ...where,
      speakerId: speaker.id,
      aboutId: st.about.id,
      kind: st.kind,
      witnessIds: [listener.id, human.id].filter((id) => id !== st.about.id),
      knownBy: [speaker.id, listener.id, human.id],
    });
    const you = st.about.id === human.id;
    const text = `Ao entrar ${castleRoom(where.room).at}, você pega {user} ${you ? CAUGHT[st.kind].you : CAUGHT[st.kind].other}.`;
    return {
      kind: SimulationEventKind.REACTION,
      tone: isNegative(st.kind) ? PhraseTone.SUSPICION : PhraseTone.FRIENDLY,
      text,
      playerIds: idsFor(text, [speaker, listener, st.about], [human.id]),
      isPrivate: true,
    };
  }
  return null;
}

/** Fofocas recentes sobre `aboutId` que ainda não chegaram a ele(a). */
function untold(store: GossipStore, aboutId: string, day: number): Rumor[] {
  return (store.rumors ?? []).filter((r) => r.aboutId === aboutId && !r.knownBy.includes(aboutId) && day - r.day <= RUMOR_DAYS);
}

/** Quem gosta mais do citado do que de quem falou conta para ele(a). */
function wouldTell(matrix: RelationshipMatrix, teller: SimPlayer, aboutId: string, speakerId: string): boolean {
  const toAbout = matrix.get(teller.id, aboutId);
  return (toAbout.liking >= 58 || toAbout.allied) && toAbout.liking > matrix.get(teller.id, speakerId).liking;
}

/**
 * Alguém que sabe o que falaram do jogador (e gosta mais dele do que de quem falou) conta, a sós:
 * "fulano estava falando de você na cozinha". `among`: quem pode contar agora (quem está no mesmo cômodo,
 * ou o castelo inteiro). Uma fofoca por vez.
 */
export function tellHuman(rng: Rng, matrix: RelationshipMatrix, store: GossipStore, among: readonly SimPlayer[], human: SimPlayer, day: number, kind: SimulationEventKind = SimulationEventKind.REACTION): NarratedEvent | null {
  for (const rumor of shuffle(rng, untold(store, human.id, day))) {
    const teller = among.find((p) => p.id !== rumor.speakerId && p.id !== human.id && rumor.knownBy.includes(p.id) && wouldTell(matrix, p, human.id, rumor.speakerId));
    const speaker = among.find((p) => p.id === rumor.speakerId) ?? undefined;
    if (!teller) continue;
    rumor.knownBy = [...rumor.knownBy, human.id];
    matrix.adjust(teller.id, human.id, { trust: 2 });
    if (isNegative(rumor.kind)) matrix.adjust(human.id, rumor.speakerId, { trust: -10 });
    const cast = speaker ? [teller.id, speaker.id, human.id] : [teller.id, rumor.speakerId, human.id];
    return {
      kind,
      tone: isNegative(rumor.kind) ? PhraseTone.SUSPICION : PhraseTone.FRIENDLY,
      text: `{user} te puxa num canto: "{user1} estava falando de você ${whereSaid(rumor)}. ${TOLD_YOU[rumor.kind]}"`,
      playerIds: cast,
      isPrivate: true,
    };
  }
  return null;
}

/**
 * A fofoca anda (durante a simulação de cada momento): quem sabe o que falaram de alguém e gosta mais dessa
 * pessoa do que de quem falou conta para ela, que passa a olhar diferente para quem falou. Quando foi o
 * jogador quem falou, o citado pode vir tirar satisfação (ou agradecer). O que o jogador ouviu de si mesmo
 * chega por `tellHuman`.
 */
export function spreadGossip(rng: Rng, matrix: RelationshipMatrix, store: GossipStore, active: readonly SimPlayer[], human: SimPlayer | undefined, day: number): NarratedEvent[] {
  const events: NarratedEvent[] = [];
  const byId = new Map(active.map((p) => [p.id, p]));
  let narrated = 0;
  for (const rumor of store.rumors ?? []) {
    if (day - rumor.day > RUMOR_DAYS || rumor.aboutId === human?.id) continue;
    const about = byId.get(rumor.aboutId);
    const speaker = byId.get(rumor.speakerId);
    if (!about || !speaker || rumor.knownBy.includes(about.id) || !chance(rng, 0.5)) continue;
    const teller = active.find((p) => p.id !== speaker.id && p.id !== about.id && p.id !== human?.id && rumor.knownBy.includes(p.id) && wouldTell(matrix, p, about.id, speaker.id));
    if (!teller) continue;
    rumor.knownBy = [...rumor.knownBy, about.id];
    const negative = isNegative(rumor.kind);
    const heat = 0.6 + about.traits.grudge / 125;
    matrix.adjust(about.id, speaker.id, negative ? { trust: -8, hatred: 8, liking: -4 } : { liking: 6, trust: 4 }, negative ? heat : 1);
    matrix.adjust(about.id, teller.id, { trust: 2, liking: 2 });
    const where = whereSaid(rumor);
    if (speaker.id === human?.id) {
      // O que o jogador disse voltou para o citado: ele(a) vem cobrar (ou agradecer).
      const angry = negative && matrix.get(about.id, human.id).hatred >= 35;
      if (angry || !negative) {
        events.push({
          kind: SimulationEventKind.APPROACH,
          tone: negative ? PhraseTone.CONFLICT : PhraseTone.FRIENDLY,
          text: negative
            ? `{user} veio tirar satisfação com {user1}: "Me contaram o que você disse de mim ${where}."`
            : `{user} veio agradecer {user1}: "Soube que você me defendeu ${where}."`,
          playerIds: [about.id, human.id],
          isPrivate: true,
        });
      }
    } else if (narrated < 2) {
      narrated++;
      events.push({
        kind: SimulationEventKind.NARRATION,
        tone: negative ? PhraseTone.SUSPICION : PhraseTone.FRIENDLY,
        text: `{user} contou a {user1} o que {user2} disse dele(a) ${where}.`,
        playerIds: [teller.id, about.id, speaker.id],
        isPrivate: true,
      });
    }
  }
  return events;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
