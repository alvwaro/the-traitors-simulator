import { Day, Player, Season } from '../../domain/entities';
import { GamePhase, SimulationEventKind } from '../../domain/enums';
import { gameRng, isArrivalDay, pickOne, SimulationEngine, SimulationFlags, SpecialMoment, specialMoment } from '../../domain/simulation';
import { Repositories } from '../ports/IUnitOfWork';
import { hostOpening } from './hosting';
import { isScene, momentLabel, MomentKey, WatchedMoment, watchedMoment } from './moments';
import { activeSim, appendPhaseEvents, ensureRelationships } from './simulation';

/** Até onde a narrativa da fase atual chegou. */
export interface PhaseProgress {
  /** O que a simulação tinha a contar agora já foi contado. */
  told: boolean;
  /** Quem assiste: o momento em que a narrativa parou (null com o jogador no castelo e na temporada manual). */
  watched: WatchedMoment | null;
}

export async function phaseProgress(repos: Repositories, season: Season, day: Day, phase: GamePhase, players: readonly Player[]): Promise<PhaseProgress> {
  const events = (await repos.simulationEvents.findByDay(day.id)).map((e) => e.toJSON()).filter((e) => e.phase === phase);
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

/** Abre um momento: o título na narrativa, quem chega ao castelo hoje (na mesa redonda, o Convidado Surpresa) e a fala de quem apresenta. */
export async function openMoment(repos: Repositories, season: Season, day: Day, phase: GamePhase, key: MomentKey, traitor = true): Promise<void> {
  const players = await repos.players.findBySeason(season.id);
  const special = specialNow(season, day.number, phase, players);
  const moment = { seasonId: season.id, dayId: day.id, phase };
  await appendPhaseEvents(repos, moment, [momentTitle(key, traitor, day.number, special)]);
  if (key === 'TABLE') await welcomeGuest(repos, season, day, players);
  await appendPhaseEvents(repos, moment, hostOpening(season, day.number, key, special, players));
}

/** Convidado Surpresa: alguém do banco de personagens entra no jogo, como Fiel, antes de a mesa redonda começar. */
async function welcomeGuest(repos: Repositories, season: Season, day: Day, players: readonly Player[]): Promise<void> {
  const flags = { ...(season.simState as SimulationFlags) };
  const arrivals = flags.arrivals ?? [];
  const activeCount = players.filter((p) => p.isActive()).length;
  if (!isArrivalDay(flags, day.number, activeCount, players.length - arrivals.length, season.dynamics.LATE_ARRIVAL?.arrivals ?? 0)) return;

  const known = new Set(players.map((p) => p.characterId));
  const names = new Set(players.map((p) => p.name.toLowerCase()));
  const bank = (await repos.characters.findByIds(season.reserveIds)).filter((c) => !known.has(c.id) && !names.has(c.name.toLowerCase()));
  const character = pickOne(gameRng, bank);
  if (!character) return;

  const player = Player.create({ seasonId: season.id, name: character.name, imageUrl: character.imageUrl, characterId: character.id, behaviorIds: character.behaviorIds });
  await repos.players.create(player);
  const state = await ensureRelationships(repos, season.id);
  const human = state.players.find((p) => p.isHuman && p.isActive());
  const engine = new SimulationEngine({
    rng: gameRng,
    matrix: state.matrix,
    everyone: state.sim,
    activeIds: activeSim(state).map((p) => p.id),
    phrases: [],
    money: String,
    day: day.number,
    flags,
    humanId: human?.id,
    dynamics: season.dynamics,
  });
  engine.entrance(state.sim.find((p) => p.id === player.id)!);
  await repos.relationships.saveMany(season.id, state.matrix.changed());
  season.recordSimState({ ...engine.flags, arrivals: [...arrivals, { day: day.number, playerId: player.id }] });
  await repos.seasons.update(season);
  await appendPhaseEvents(repos, { seasonId: season.id, dayId: day.id, phase: GamePhase.ROUND_TABLE }, engine.events);
}
