import { HostPersona } from './enums';
import { HOST_SCRIPTS, PAUSE_BEHIND, type Beat, type HostMoment } from './hostScripts';
import { pickOne, seededRng, type Rng } from './random';

export type { HostMoment } from './hostScripts';

/**
 * Quem apresenta a temporada (opcional). As cenas saem prontas daqui para a simulação (backend) e para a temporada
 * manual (frontend). As falas têm o próprio sorteio, pela temporada: com ou sem apresentador(a), o jogo é o mesmo.
 */
export interface HostProfile {
  name: string;
  imageUrl: string | null;
  persona: HostPersona;
}

/** Uma linha da cena no formato dos acontecimentos: {user}, {user1}... e quem é cada um. */
export interface HostLine {
  text: string;
  playerIds: string[];
  /** Só quem está nela percebe (os passos atrás da cadeira, de olhos vendados). */
  isPrivate?: boolean;
}

/** Quem está em cena nas duas aberturas. */
export interface HostScene {
  persona: HostPersona;
  /** A mesma semente (a temporada) devolve sempre as mesmas falas. */
  seed: string;
  /** Os jogadores, de quem mais se adianta a quem mais se esconde. */
  playerIds: readonly string[];
  /** O jogador do usuário: é com ele que quem apresenta mexe, e a cena nunca decide o que ele fez. */
  humanId?: string | null;
}

/** A escolha dos Traidores, em partes: entre os passos, quem chama coloca os toques no ombro. */
export interface SelectionScene {
  /** Do salão às vendas. */
  before: HostLine[];
  /** De olhos vendados: os passos em volta da mesa. */
  steps: HostLine[];
  /** Os passos param atrás do jogador do usuário (vazio sem ele)... */
  pause: HostLine[];
  /** ...e, sem o toque no ombro, seguem adiante. */
  passed: HostLine[];
  /** Sem as vendas. */
  after: HostLine[];
}

/** Um momento depois da abertura: uma fala só. */
export interface HostCue {
  persona: HostPersona;
  seed: string;
  moment: HostMoment;
  /** O dia (na mesa final, a rodada também conta): as variações passam em ordem, sem repetir antes da hora. */
  turn: number;
  /** Quem morreu ({victim}) e quantos restam ({count}). */
  victimId?: string | null;
  count?: number;
}

/** A narração que abre a chegada, com ou sem apresentador(a). */
export const gatesOpen = (players: number): string =>
  `Os portões do castelo se abrem. ${players} desconhecidos chegam às Highlands, cada um escondendo as próprias intenções.`;

/** O toque no ombro, de olhos vendados. */
export const SHOULDER_TAP = 'Um toque no ombro: {user} agora é Traidor(a).';

type Marks = Readonly<Record<string, string | undefined>>;

/** Troca os marcadores do roteiro: as pessoas viram {user}, {user1}... na ordem em que aparecem; o resto, o valor. */
function lineOf(template: string, people: Marks, values: Marks): HostLine {
  const playerIds: string[] = [];
  const text = template.replace(/\{(\w+)\}/g, (mark, key: string) => {
    const id = people[key];
    if (id === undefined) return values[key] ?? mark;
    if (!playerIds.includes(id)) playerIds.push(id);
    const slot = playerIds.indexOf(id);
    return slot === 0 ? '{user}' : `{user${slot}}`;
  });
  return { text, playerIds };
}

/** Quem conta a cena: de cada passo do roteiro, uma variação (que pode ter mais de uma linha). */
function teller(rng: Rng, people: Marks, values: Marks = {}): (beat: Beat) => HostLine[] {
  return (beat) => {
    const variant = pickOne(rng, beat)!;
    return (typeof variant === 'string' ? [variant] : variant).map((line) => lineOf(line, people, values));
  };
}

const rngOf = (seed: string, scene: string): Rng => seededRng(`${seed}:apresentador:${scene}`);

/** A chegada: todos em frente ao castelo, por enquanto iguais. `prize`: o teto do prêmio, já formatado (null: sem teto). */
export function arrivalScene({ persona, seed, playerIds, humanId, prize }: HostScene & { prize?: string | null }): HostLine[] {
  const script = HOST_SCRIPTS[persona].arrival;
  const rng = rngOf(seed, 'chegada');
  const others = playerIds.filter((id) => id !== humanId);
  const guest = humanId ?? pickOne(rng, others.slice(1, -1)) ?? others[0];
  const say = teller(rng, { guest, bold: others[0], shy: others.at(-1) }, { count: String(playerIds.length), prize: prize ?? undefined });
  const { entrance, welcome, look, tease, question, equal, table, rules, openPrize, aside, enter } = script;
  return [entrance, welcome, look, tease, question, equal, table, rules, prize ? script.prize : openPrize, aside, enter].flatMap(say);
}

/** A mesa redonda do primeiro dia: as vendas, os passos e, quando elas caem, Traidores e Fiéis. */
export function selectionScene({ persona, seed, playerIds, humanId }: HostScene): SelectionScene {
  const { room, sit, last, how, warning, blindfold, steps, unmask, changed, farewell, close } = HOST_SCRIPTS[persona].selection;
  const rng = rngOf(seed, 'escolha');
  const say = teller(rng, { guest: pickOne(rng, playerIds.filter((id) => id !== humanId)) });
  const behindYou = teller(rng, { guest: humanId ?? undefined });
  const privately = (beats: Beat[]): HostLine[] => (humanId ? beats.flatMap(behindYou).map((line) => ({ ...line, playerIds: [humanId], isPrivate: true })) : []);
  return {
    before: [room, sit, last, how, warning, blindfold].flatMap(say),
    steps: steps.flatMap(say),
    pause: privately([PAUSE_BEHIND.stop, PAUSE_BEHIND.hold]),
    passed: privately([PAUSE_BEHIND.pass]),
    after: [unmask, changed, farewell, close].flatMap(say),
  };
}

/** O primeiro encontro na torre: só os Traidores ouvem. */
export function conclaveScene({ persona, seed, traitors }: Pick<HostScene, 'persona' | 'seed'> & { traitors: number }): HostLine[] {
  const { entrance, greeting, alone, order } = HOST_SCRIPTS[persona].conclave;
  return [entrance, traitors > 1 ? greeting : alone, order].flatMap(teller(rngOf(seed, 'torre'), {}));
}

/** Depois da abertura, quem apresenta só pontua os momentos. */
export function hostRemark({ persona, seed, moment, turn, victimId, count }: HostCue): HostLine {
  const lines = HOST_SCRIPTS[persona].remarks[moment];
  const first = Math.floor(rngOf(seed, moment)() * lines.length);
  return lineOf(lines[(first + turn) % lines.length], { victim: victimId ?? undefined }, { count: count === undefined ? undefined : String(count) });
}

/** Na escolha dos Traidores, a linha que põe (ON) ou tira (OFF) as vendas: é o que escurece a tela. */
export function blindfoldCue(text: string): 'ON' | 'OFF' | null {
  if (/(?:ponham|coloquem) as vendas/i.test(text)) return 'ON';
  return /(?:tirar|tirem) as vendas/i.test(text) ? 'OFF' : null;
}

export interface HostStyle {
  id: HostPersona;
  label: string;
  inspiration: string;
  description: string;
  /** Falas soltas, para ouvir o estilo antes de escolher. */
  samples: readonly string[];
}

/** Os estilos de quem apresenta, com uma amostra das falas de cada um. */
export const HOST_STYLES: readonly HostStyle[] = Object.freeze(
  Object.values(HostPersona).map((id) => {
    const { label, inspiration, description, arrival, selection, remarks } = HOST_SCRIPTS[id];
    const lines = [...arrival.welcome, ...selection.farewell, ...remarks.TABLE, ...remarks.MISSION].flat();
    // Só o que se entende sozinho: a fala inteira, sem marcação de cena nem nomes.
    return { id, label, inspiration, description, samples: lines.filter((line) => line.startsWith('"') && !line.includes('{')) };
  }),
);

export function hostStyle(persona: HostPersona): HostStyle {
  return HOST_STYLES.find((style) => style.id === persona)!;
}
