import { Day, Player, Season } from '../../domain/entities';
import { GamePhase } from '../../domain/enums';
import { gameRng, isArrivalDay, pickOne, rivalryWaiting, SimulationEngine, SimulationFlags } from '../../domain/simulation';
import { Repositories } from '../ports/IUnitOfWork';
import { awayChatter } from './chatter';
import { engineFor, libraryPhrases } from './engine';
import { appendPhaseEvents, ensureRelationships, SimulationState } from './simulation';

/** Grava o que aconteceu à mesa antes de alguém votar: sentimentos, a memória da temporada e a narrativa. */
async function keep(repos: Repositories, season: Season, day: Day, state: SimulationState, engine: SimulationEngine, extra: SimulationFlags = {}): Promise<void> {
  await repos.relationships.saveMany(season.id, state.matrix.changed());
  season.recordSimState({ ...engine.flags, ...extra });
  await repos.seasons.update(season);
  await appendPhaseEvents(repos, { seasonId: season.id, dayId: day.id, phase: GamePhase.ROUND_TABLE }, engine.events);
}

/** Convidado Surpresa: alguém do banco de personagens entra no jogo, como Fiel, antes de a mesa redonda começar. */
export async function welcomeGuest(repos: Repositories, season: Season, day: Day, players: readonly Player[]): Promise<void> {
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
  const engine = engineFor(season, day, state, flags);
  engine.entrance(state.sim.find((p) => p.id === player.id)!);
  await keep(repos, season, day, state, engine, { arrivals: [...arrivals, { day: day.number, playerId: player.id }] });
}

/**
 * Rivalidade Mortal com o jogador à mesa: o debate e o embate acontecem assim que todos se sentam, e a noite espera
 * por ele (ver RivalryUseCase). Sem embate nada se grava: a mesa inteira acontece depois do voto.
 */
export async function openRivalry(repos: Repositories, season: Season, day: Day): Promise<void> {
  if (!season.dynamics.RIVALRY) return;
  const state = await ensureRelationships(repos, season.id);
  if (!state.players.some((p) => p.isHuman && p.isActive())) return;
  const flags = structuredClone(season.simState) as SimulationFlags;
  const engine = engineFor(season, day, state, flags, { phrases: await libraryPhrases(repos) });
  if (!engine.rivalryTonight()) return;
  // O que se falou na tarde no castelo vem antes de todos se sentarem.
  engine.narrator.events.push(...awayChatter(season, day.number, GamePhase.ROUND_TABLE, state, flags));
  engine.gossip();
  engine.openTable();
  if (rivalryWaiting(engine.flags, day.number)) await keep(repos, season, day, state, engine);
}
