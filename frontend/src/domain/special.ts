import type { GamePhase } from './enums';
import { phaseLabel } from './labels';
import { momentOf } from './moments';
import type { DayHistory, GameState, SimulationEventRecord } from './models';

/** O que toma o lugar de uma fase naquele dia: o jantar do veneno (torre) ou o Círculo de Fogo (mesa redonda). */
export type SpecialMoment = NonNullable<GameState['special']>;

export const specialLabel: Record<SpecialMoment, string> = { DINNER: 'O Jantar', FIRE_CIRCLE: 'Círculo de Fogo' };

/** O nome da fase na tela: o momento do dia, o que toma o lugar dela hoje ou o nome de sempre. */
export function currentLabel(state: Pick<GameState, 'phase' | 'special' | 'player' | 'moment'>): string {
  const moment = momentOf(state)?.label;
  if (moment) return moment;
  if (state.special) return specialLabel[state.special];
  return state.phase ? phaseLabel[state.phase] : '';
}

/** Num dia já contado, pelo que ficou na narrativa (a crônica não tem o estado de cada fase). */
export function specialIn(events: readonly SimulationEventRecord[], phase: GamePhase): SpecialMoment | null {
  if (phase === 'TRAITORS_MEETING' && events.some((e) => e.phase === phase && e.kind === 'DINNER')) return 'DINNER';
  if (phase === 'ROUND_TABLE' && events.some((e) => e.phase === phase && e.text.startsWith('Não há mesa redonda esta noite'))) return 'FIRE_CIRCLE';
  return null;
}

/** Quem morreu à vista de todos naquele dia (o funeral que errou o nome): o castelo não precisa do café para saber. */
export function publicDeathIn(day: Pick<DayHistory, 'events'> | null | undefined): string | null {
  return day?.events.find((e) => e.phase === 'MISSION' && e.kind === 'MURDER')?.playerIds[0] ?? null;
}
