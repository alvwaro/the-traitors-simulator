import { Day, Player, Season } from '../../domain/entities';
import { GamePhase, SimulationEventKind } from '../../domain/enums';
import { rivalryWaiting, SimulationFlags, SpecialMoment, specialMoment } from '../../domain/simulation';
import { Repositories } from '../ports/IUnitOfWork';
import { hostOpening } from './hosting';
import { isScene, momentLabel, MomentKey, WatchedMoment, watchedMoment } from './moments';
import { appendPhaseEvents } from './simulation';
import { openRivalry, welcomeGuest } from './table';

/** Até onde a narrativa da fase atual chegou. */
export interface PhaseProgress {
  /** O que a simulação tinha a contar agora já foi contado. */
  told: boolean;
  /** Quem assiste: o momento em que a narrativa parou (null com o jogador no castelo e na temporada manual). */
  watched: WatchedMoment | null;
}

export async function phaseProgress(repos: Repositories, season: Season, day: Day, phase: GamePhase, players: readonly Player[]): Promise<PhaseProgress> {
  const all = (await repos.simulationEvents.findByDay(day.id)).map((e) => e.toJSON()).filter((e) => e.phase === phase);
  // Mesa aberta por um embate, com os votos por dar: o que já se ouviu é só o começo dela.
  const events = phase === GamePhase.ROUND_TABLE && rivalryWaiting(season.simState as SimulationFlags, day.number) ? all.filter((e) => !isScene(e)) : all;
  const watching = season.isAutomatic() && !players.some((p) => p.isHuman && p.isActive());
  const watched = watching ? watchedMoment(day.number, phase, events) : null;
  return { told: watched ? watched.told : events.some(isScene), watched };
}

/** O jantar do veneno ou o Círculo de Fogo, se hoje um deles toma o lugar desta fase. */
export function specialNow(season: Season, day: number, phase: GamePhase | null, players: readonly Player[]): SpecialMoment | null {
  const active = players.filter((p) => p.isActive());
  return specialMoment(season.simState as SimulationFlags, day, phase, active.length, active.filter((p) => p.isTraitor()).length);
}

/** O título que abre um momento na narrativa. */
export function momentTitle(key: MomentKey, traitor: boolean, day: number, special: SpecialMoment | null) {
  return { kind: SimulationEventKind.MOMENT, tone: null, text: momentLabel(key, traitor, day, special), playerIds: [] };
}

/**
 * Abre um momento: o título na narrativa e a fala de quem apresenta. Na mesa redonda, antes dela chega o Convidado
 * Surpresa e, depois, se a noite for de Rivalidade Mortal, a mesa começa (e espera a palavra do jogador).
 */
export async function openMoment(repos: Repositories, season: Season, day: Day, phase: GamePhase, key: MomentKey, traitor = true): Promise<void> {
  const players = await repos.players.findBySeason(season.id);
  const special = specialNow(season, day.number, phase, players);
  const moment = { seasonId: season.id, dayId: day.id, phase };
  await appendPhaseEvents(repos, moment, [momentTitle(key, traitor, day.number, special)]);
  if (key === 'TABLE') await welcomeGuest(repos, season, day, players);
  await appendPhaseEvents(repos, moment, hostOpening(season, day.number, key, special, players));
  if (key === 'TABLE' && special !== 'FIRE_CIRCLE') await openRivalry(repos, season, day);
}
