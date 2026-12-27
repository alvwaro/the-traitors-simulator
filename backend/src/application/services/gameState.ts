import { MIN_PLAYERS_TO_START } from '../../domain/rules';
import { Season } from '../../domain/entities';
import { GamePhase, PlayerStatus } from '../../domain/enums';
import { GameStateOutput } from '../dtos/GameDTOs';
import { Repositories } from '../ports/IUnitOfWork';
import { requireSeason } from './gameGuards';
import { pendingRequirement } from './phaseRequirements';
import { watchView } from './moments';
import { phaseProgress, specialNow } from './progress';
import { buildPlayerView, maskPlayer, viewerOf } from './playerView';

/** Monta a "foto" atual da temporada que o front usa para renderizar a tela. */
export async function readGameState(repos: Repositories, seasonId: string): Promise<GameStateOutput> {
  const season = await requireSeason(repos, seasonId);
  const players = await repos.players.findBySeason(season.id);
  const prizePot = await repos.prizes.getPrizePot(season.id);
  const winners = await repos.winners.findBySeason(season.id);

  let pending: string | null = null;
  const day = season.currentDay !== null ? await repos.days.findBySeasonAndNumber(season.id, season.currentDay) : null;
  if (season.isInSetup()) {
    pending = players.length < MIN_PLAYERS_TO_START ? `Adicione ao menos ${MIN_PLAYERS_TO_START} jogadores` : null;
  } else if (season.isInProgress() && season.currentDay !== null && season.currentPhase !== null) {
    if (day) pending = await pendingRequirement(repos, season, day, season.currentPhase);
  }

  const viewer = viewerOf(season, players, day?.id ?? null);
  const shown = players.map((p) => maskPlayer(p.toJSON(), viewer));
  const seasonJson = season.toJSON();
  const phase = season.currentPhase;
  const special = specialNow(season, season.currentDay ?? 0, phase, players);
  const progress = day && phase ? await phaseProgress(repos, season, day, phase, players) : null;
  const player = await buildPlayerView(repos, season, players, day);
  const lastDay = season.isEndgame() || phase === GamePhase.ENDGAME_ROUND_TABLE;
  return {
    // A memória da simulação pode revelar reviravoltas (ex.: veneno armado); o participante não vê.
    season: viewer.hide ? { ...seasonJson, simState: {} } : seasonJson,
    day: season.currentDay,
    phase: season.currentPhase,
    pendingRequirement: pending,
    phaseSimulated: season.isAutomatic() && !!progress?.told,
    prizePot,
    activePlayers: shown.filter((p) => p.status === PlayerStatus.ACTIVE),
    eliminatedPlayers: shown.filter((p) => p.status !== PlayerStatus.ACTIVE),
    winners: winners.map((w) => w.toJSON()),
    special,
    moment: progress?.watched && day && season.isInProgress() ? watchView(progress.watched, day.number, lastDay, special) : (player?.moment ?? null),
    player,
    canGoBack: await canGoBack(repos, season),
  };
}

/** Temporada manual: dá para desfazer um registro guardado ou, sem nenhum, voltar para a fase anterior. */
async function canGoBack(repos: Repositories, season: Season): Promise<boolean> {
  if (season.isAutomatic() || season.isInSetup()) return false;
  if ((await repos.snapshots.count(season.id)) > 0) return true;
  return season.isInProgress() && !(season.currentDay === 1 && season.currentPhase === GamePhase.ARRIVAL);
}
