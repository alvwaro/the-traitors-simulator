import { Season } from '../../domain/entities';
import { GamePhase } from '../../domain/enums';
import { NarratedEvent, roomChatter, seededRng, SimulationFlags } from '../../domain/simulation';
import { roomsNow } from './playerView';
import { activeSim, SimulationState } from './simulation';

/** A simulação desta fase encerra o momento livre (com cômodos) de qual fase. */
const ROOM_MOMENT_ENDING: Partial<Record<GamePhase, GamePhase>> = {
  [GamePhase.TRAITOR_SELECTION]: GamePhase.ARRIVAL,
  [GamePhase.MISSION]: GamePhase.MISSION,
  [GamePhase.ROUND_TABLE]: GamePhase.ROUND_TABLE,
  [GamePhase.TRAITORS_MEETING]: GamePhase.TRAITORS_MEETING,
};

/**
 * Cômodos do castelo: conversas nos cômodos longe do jogador, no momento livre que acaba agora (depois da
 * chegada, do café, da missão ou da mesa redonda). Sorteio com semente: a missão interativa, que roda de novo
 * a cada resposta, vê sempre as mesmas conversas.
 */
export function awayChatter(season: Season, day: number, phase: GamePhase, state: SimulationState, flags: SimulationFlags): NarratedEvent[] {
  const moment = ROOM_MOMENT_ENDING[phase];
  const human = state.sim.find((p) => p.id === state.players.find((x) => x.isHuman)?.id);
  if (!season.dynamics.ROOMS || !moment || !human) return [];
  const npcs = activeSim(state).filter((p) => p.id !== human.id);
  const placement = roomsNow(season, day, moment, npcs);
  const here = flags.human?.room;
  const humanRoom = here?.day === day && here.phase === moment ? here.roomId : undefined;
  return roomChatter({ rng: seededRng(`${season.id}:${day}:${phase}:chatter`), matrix: state.matrix, store: flags, placement, npcs, human, humanRoom });
}
