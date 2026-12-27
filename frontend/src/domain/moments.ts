import { GamePhase } from './enums';
import type { DayMoment, GameState } from './models';
import { trackFor } from './phaseTrack';

/** Momentos livres: ninguém está à mesa, na missão ou na torre. */
export const FREE_MOMENTS: readonly string[] = ['ARRIVAL_MORNING', 'MORNING', 'AFTERNOON', 'EVENING'];

/** O momento do dia nas temporadas simuladas: o de quem joga ou, assistindo, onde a narrativa parou. */
export function momentOf(state: Pick<GameState, 'player' | 'moment'>): DayMoment | null {
  if (state.player && !state.player.spectator) return state.player.moment ?? null;
  return state.moment ?? null;
}

type Step = { key: string; label: string };

/**
 * Temporada manual: os mesmos momentos das simuladas, com o que cada fase registra no segundo deles. A diferença é o
 * primeiro dia, que aqui continua com missão (é o registro de um programa que pode ter tido uma).
 */
const PARTS: Record<GamePhase, readonly Step[]> = {
  ARRIVAL: [{ key: 'ARRIVAL', label: 'Chegada' }, { key: 'ARRIVAL_MORNING', label: 'Manhã no Castelo' }],
  TRAITOR_SELECTION: [{ key: 'SELECTION', label: 'Escolha dos Traidores' }],
  BREAKFAST: [{ key: 'BREAKFAST', label: 'Café da Manhã' }],
  MISSION: [{ key: 'MORNING', label: 'Manhã no Castelo' }, { key: 'MISSION', label: 'Missão' }],
  ROUND_TABLE: [{ key: 'AFTERNOON', label: 'Tarde no Castelo' }, { key: 'TABLE', label: 'Mesa Redonda' }],
  TRAITORS_MEETING: [{ key: 'EVENING', label: 'Noite no Castelo' }, { key: 'NIGHT', label: 'Torre dos Traidores' }],
  ENDGAME_ROUND_TABLE: [{ key: 'FINAL', label: 'Mesa Final' }],
  FINALE: [{ key: 'FINALE', label: 'Revelação' }],
};

const NEXT: Record<string, string> = {
  ARRIVAL_MORNING: 'Explorar o castelo',
  MISSION: 'Ir para a missão',
  TABLE: 'Ir para a mesa redonda',
  NIGHT: 'Subir para a torre',
};

/** Os momentos de uma fase, na ordem. */
export function partsOf(phase: GamePhase, day: number): readonly Step[] {
  if (day > 1) return PARTS[phase];
  if (phase === GamePhase.MISSION) return PARTS.MISSION.slice(1);
  if (phase === GamePhase.TRAITORS_MEETING) return [{ key: 'EVENING', label: 'Tarde no Castelo' }, { key: 'NIGHT', label: 'Conclave dos Traidores' }];
  return PARTS[phase];
}

/** O momento da temporada manual. `second`: o usuário já seguiu para a segunda parte da fase. */
export function manualMoment(state: Pick<GameState, 'day' | 'phase' | 'season'>, second: boolean): DayMoment | null {
  const { day, phase, season } = state;
  if (!day || !phase || season.mode !== 'MANUAL') return null;
  const steps = trackFor(day, phase, season.status === 'ENDGAME' || season.status === 'FINISHED').flatMap((p) => partsOf(p, day));
  const parts = partsOf(phase, day);
  const here = parts[second ? parts.length - 1 : 0];
  const following = steps[steps.findIndex((s) => s.key === here.key) + 1];
  return {
    ...here,
    next: here === parts.at(-1) ? null : NEXT[parts[parts.length - 1].key],
    steps: [...steps],
    following: following?.label ?? null,
  };
}
