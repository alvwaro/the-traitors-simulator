import { GamePhase, SimulationEventKind } from '../../domain/enums';
import type { SpecialMoment } from '../../domain/simulation';
import type { DayMoment } from '../dtos/GameDTOs';

/**
 * Os momentos do dia nas temporadas simuladas: cada um é uma tela, com pouca coisa nela. Valem para quem joga (com ou
 * sem os cômodos do castelo) e para quem assiste (a automática, ou o jogador que já saiu).
 *
 *  Dia 1: Chegada (a cena) → Manhã no Castelo (cômodos) → Mesa Redonda (a escolha dos traidores, sem conversa) →
 *         Tarde no Castelo (cômodos) → Conclave dos Traidores (a torre). Não há missão no primeiro dia.
 *  Demais: Café da Manhã (todos juntos) → Manhã no Castelo (cômodos) → Missão → Tarde no Castelo (cômodos) →
 *          Mesa Redonda (todos juntos e o voto) → Noite no Castelo (cômodos) → Torre dos Traidores / A Noite.
 *  Último: Café da Manhã → Manhã no Castelo → Missão → Mesa Final.
 *
 * Algumas fases do jogo têm dois momentos (a chegada e a manhã; a tarde e a mesa; a noite no castelo e a torre):
 * a segunda parte começa quando o usuário decide seguir (ver NextMomentUseCase). A do jogador fica gravada como `Stage`;
 * quem assiste está onde a narrativa parou: cada momento começa com um acontecimento MOMENT (o título dele).
 */
export type MomentKey = 'ARRIVAL' | 'ARRIVAL_MORNING' | 'SELECTION' | 'BREAKFAST' | 'MORNING' | 'MISSION' | 'AFTERNOON' | 'TABLE' | 'EVENING' | 'NIGHT' | 'FINAL';

export type StageName = 'MORNING' | 'TABLE' | 'TOWER';

/** A segunda parte de uma fase: desde quando (a sequência do último acontecimento antes dela) e quantas conversas já tinham sido usadas. */
export interface Stage {
  day: number;
  phase: GamePhase;
  name: StageName;
  offset: number;
  since: number;
}

/** Fases com duas partes e o nome da segunda. */
export const STAGE_OF: Partial<Record<GamePhase, StageName>> = {
  [GamePhase.ARRIVAL]: 'MORNING',
  [GamePhase.ROUND_TABLE]: 'TABLE',
  [GamePhase.TRAITORS_MEETING]: 'TOWER',
};

/** Em qual momento o jogador está. `started`: a fase já foi simulada (ou a missão interativa já começou). */
export function momentKey(phase: GamePhase | null, started: boolean, stage: Stage | undefined): MomentKey | null {
  switch (phase) {
    case GamePhase.ARRIVAL:
      return stage ? 'ARRIVAL_MORNING' : 'ARRIVAL';
    case GamePhase.TRAITOR_SELECTION:
      return 'SELECTION';
    case GamePhase.BREAKFAST:
      return 'BREAKFAST';
    case GamePhase.MISSION:
      return started ? 'MISSION' : 'MORNING';
    case GamePhase.ROUND_TABLE:
      return stage || started ? 'TABLE' : 'AFTERNOON';
    case GamePhase.TRAITORS_MEETING:
      return stage || started ? 'NIGHT' : 'EVENING';
    case GamePhase.ENDGAME_ROUND_TABLE:
      return 'FINAL';
    default:
      return null;
  }
}

const LABELS: Record<MomentKey, string> = {
  ARRIVAL: 'Chegada',
  ARRIVAL_MORNING: 'Manhã no Castelo',
  SELECTION: 'Mesa Redonda',
  BREAKFAST: 'Café da Manhã',
  MORNING: 'Manhã no Castelo',
  MISSION: 'Missão',
  AFTERNOON: 'Tarde no Castelo',
  TABLE: 'Mesa Redonda',
  EVENING: 'Noite no Castelo',
  NIGHT: 'A Noite',
  FINAL: 'Mesa Final',
};

/** O que acontece hoje no lugar da mesa redonda ou da torre. */
export const SPECIAL_LABELS: Record<SpecialMoment, string> = { DINNER: 'O Jantar', FIRE_CIRCLE: 'Círculo de Fogo' };

/** O nome do momento. No primeiro dia, a noite no castelo é a tarde e a torre é o primeiro conclave. */
export function momentLabel(key: MomentKey, traitor: boolean, day = 2, special: SpecialMoment | null = null): string {
  if (special === 'FIRE_CIRCLE' && key === 'TABLE') return SPECIAL_LABELS.FIRE_CIRCLE;
  if (special === 'DINNER' && key === 'NIGHT') return SPECIAL_LABELS.DINNER;
  if (day <= 1 && key === 'EVENING') return 'Tarde no Castelo';
  if (day <= 1 && key === 'NIGHT') return 'Conclave dos Traidores';
  return key === 'NIGHT' && traitor ? 'Torre dos Traidores' : LABELS[key];
}

const FIRST_DAY: readonly MomentKey[] = ['ARRIVAL', 'ARRIVAL_MORNING', 'SELECTION', 'EVENING', 'NIGHT'];
const REGULAR_DAY: readonly MomentKey[] = ['BREAKFAST', 'MORNING', 'MISSION', 'AFTERNOON', 'TABLE', 'EVENING', 'NIGHT'];
const LAST_DAY: readonly MomentKey[] = ['BREAKFAST', 'MORNING', 'MISSION', 'FINAL'];

/** Os momentos do dia, na ordem (a trilha no alto da tela). */
export function daySteps(day: number, lastDay: boolean, traitor: boolean, special: SpecialMoment | null = null): { key: MomentKey; label: string }[] {
  let keys = REGULAR_DAY;
  if (day <= 1) keys = FIRST_DAY;
  else if (lastDay) keys = LAST_DAY;
  return keys.map((key) => ({ key, label: momentLabel(key, traitor, day, special) }));
}

/** Momentos em que se anda pelos cômodos (nos outros, todos estão juntos, ou é a missão, ou a torre). */
export const ROOM_MOMENTS: readonly MomentKey[] = ['ARRIVAL_MORNING', 'MORNING', 'AFTERNOON', 'EVENING'];

/** Momentos de conversa (a torre tem a conversa própria, só entre traidores). */
export function talkMoment(key: MomentKey | null, simulated: boolean, finalOpen: boolean): boolean {
  switch (key) {
    case 'BREAKFAST':
      // Primeiro a cena; depois, todos juntos.
      return simulated;
    case 'ARRIVAL_MORNING':
    case 'MORNING':
    case 'AFTERNOON':
    case 'EVENING':
      return true;
    case 'TABLE':
      return !simulated;
    case 'FINAL':
      return finalOpen;
    default:
      return false;
  }
}

/** O botão que leva à segunda parte da fase, quando é o jogador quem decide seguir. */
export function nextOf(key: MomentKey | null, simulated: boolean, nightActions: boolean, traitor: boolean, special: SpecialMoment | null = null): string | null {
  if (key === 'ARRIVAL' && simulated) return 'Explorar o castelo';
  if (key === 'AFTERNOON') return special === 'FIRE_CIRCLE' ? 'Ir para o Círculo de Fogo' : 'Ir para a mesa redonda';
  if (key === 'EVENING' && nightActions) return traitor ? 'Subir para a torre' : 'Ir para o jantar do Vidente';
  return null;
}

/** O texto do "Continuar" (simular) em cada momento. */
export function continueOf(key: MomentKey | null, simulated: boolean, special: SpecialMoment | null = null): string | null {
  if (simulated) return null;
  if (special === 'FIRE_CIRCLE' && key === 'TABLE') return 'Acender as tochas';
  if (special === 'DINNER' && key === 'EVENING') return 'Ir para o jantar';
  switch (key) {
    case 'ARRIVAL':
      return 'Abrir os portões';
    case 'BREAKFAST':
      return 'Descer para o café';
    case 'MORNING':
      return 'Ir para a missão';
    case 'EVENING':
      return 'Ir dormir';
    default:
      return null;
  }
}

const TALK_KINDS: readonly string[] = [SimulationEventKind.PLAYER, SimulationEventKind.REACTION];

/** As conversas do jogador humano: o que ele falou e o que respondeu quem estava com ele (o resto é a história do momento). */
export function isTalk(event: { kind: string }): boolean {
  return TALK_KINDS.includes(event.kind);
}

/** O que abre um momento antes de a cena dele acontecer: o título, alguém que entra antes da mesa e quem apresenta. */
const OPENING_KINDS: readonly string[] = [SimulationEventKind.MOMENT, SimulationEventKind.ENTRANCE, SimulationEventKind.HOST];

/** Um acontecimento da cena da fase: não é conversa do jogador nem só a abertura do momento. */
export function isScene(event: { kind: string }): boolean {
  return !isTalk(event) && !OPENING_KINDS.includes(event.kind);
}

/** As fases com dois momentos, na ordem. */
const PARTS: Partial<Record<GamePhase, readonly [MomentKey, MomentKey]>> = {
  [GamePhase.ARRIVAL]: ['ARRIVAL', 'ARRIVAL_MORNING'],
  [GamePhase.MISSION]: ['MORNING', 'MISSION'],
  [GamePhase.ROUND_TABLE]: ['AFTERNOON', 'TABLE'],
  [GamePhase.TRAITORS_MEETING]: ['EVENING', 'NIGHT'],
};

/** O segundo momento da fase, se ela tiver dois (no primeiro dia de temporadas antigas, a missão é um só). */
export function secondPart(phase: GamePhase): MomentKey | null {
  return PARTS[phase]?.[1] ?? null;
}

/** Quem assiste: o momento em que a narrativa parou, se ele já foi contado e o que ainda falta desta fase. */
export interface WatchedMoment {
  key: MomentKey;
  told: boolean;
  /** Já contado, e a fase ainda tem outro momento. */
  next: MomentKey | null;
  since: number;
}

export function watchedMoment(day: number, phase: GamePhase, events: readonly { sequence: number; kind: string; text: string }[]): WatchedMoment | null {
  const parts = PARTS[phase];
  if (!parts) {
    const key = momentKey(phase, true, undefined);
    return key && { key, told: events.some(isScene), next: null, since: 0 };
  }
  const title = events.filter((e) => e.kind === SimulationEventKind.MOMENT).at(-1);
  if (!title) {
    // Contada antes de a narrativa se dividir em momentos: a fase inteira já passou.
    const told = events.some(isScene);
    return { key: parts[told ? 1 : 0], told, next: null, since: 0 };
  }
  const first = title.text === momentLabel(parts[0], true, day);
  const told = events.some((e) => e.sequence > title.sequence && isScene(e));
  return { key: parts[first ? 0 : 1], told, next: first && told ? parts[1] : null, since: title.sequence };
}

/** O botão de quem assiste para o próximo momento da mesma fase. */
export function goTo(key: MomentKey, special: SpecialMoment | null = null): string {
  switch (key) {
    case 'ARRIVAL_MORNING':
      return 'Explorar o castelo';
    case 'MISSION':
      return 'Ir para a missão';
    case 'TABLE':
      return special === 'FIRE_CIRCLE' ? 'Ir para o Círculo de Fogo' : 'Ir para a mesa redonda';
    default:
      return special === 'DINNER' ? 'Ir para o jantar' : 'Subir para a torre';
  }
}

/** O que vem depois deste momento (no fim da noite, o café do dia seguinte). */
export function followingOf(key: MomentKey, steps: readonly { key: string; label: string }[]): string | null {
  const at = steps.findIndex((s) => s.key === key);
  if (at >= 0 && at < steps.length - 1) return steps[at + 1].label;
  return key === 'NIGHT' ? LABELS.BREAKFAST : null;
}

/** O momento como a tela de quem assiste mostra. */
export function watchView(at: WatchedMoment, day: number, lastDay: boolean, special: SpecialMoment | null): DayMoment {
  const steps = daySteps(day, lastDay, true, special);
  return {
    key: at.key,
    label: momentLabel(at.key, true, day, special),
    next: at.next && goTo(at.next, special),
    continueLabel: null,
    since: at.since,
    steps,
    following: followingOf(at.key, steps),
  };
}

/** A abertura de cada momento livre, para quem assiste. */
export function openingOf(key: MomentKey, day: number, special: SpecialMoment | null = null): string {
  switch (key) {
    case 'ARRIVAL_MORNING':
      return 'A manhã no castelo: cada um vai para um canto, e os grupos começam a se formar.';
    case 'MORNING':
      return 'A manhã no castelo: depois do café, as conversas continuam longe da mesa.';
    case 'AFTERNOON':
      return special === 'FIRE_CIRCLE' ? 'A tarde no castelo: hoje não há mesa redonda, e todos querem saber quem vai salvá-los.' : 'A tarde no castelo: a missão acabou, e a mesa redonda começa a ser decidida pelos cantos.';
    default:
      return day <= 1 ? 'A tarde no castelo: ninguém sabe em quem o toque no ombro caiu.' : 'A noite no castelo: antes de dormir, cada um conta a sua versão da mesa.';
  }
}

/**
 * Desde qual acontecimento da fase a tela do momento mostra (a sequência do último que fica de fora):
 * a segunda parte de uma fase começa onde o jogador seguiu; a missão e a noite do fiel, onde a cena começou.
 */
export function momentSince(key: MomentKey | null, stage: Stage | undefined, events: readonly { sequence: number; kind: string }[]): number {
  if (stage) return stage.since;
  if (key !== 'MISSION' && key !== 'NIGHT') return 0;
  const title = events.filter((e) => e.kind === SimulationEventKind.MOMENT).at(-1);
  if (title) return title.sequence;
  const scene = events.find((e) => !isTalk(e));
  if (scene) return scene.sequence - 1;
  // A cena ainda não foi gravada (missão interativa esperando a resposta): a conversa de antes fica de fora.
  return Math.max(0, ...events.map((e) => e.sequence));
}
