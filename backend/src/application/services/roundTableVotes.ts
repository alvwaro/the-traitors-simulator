import { chestProblem, persistentTie, revoteProblem, tally, type RevoteProblem } from '@traitors/shared';
import { Player, RoundTable, Season } from '../../domain/entities';
import { PlayerStatus } from '../../domain/enums';
import { DomainError } from '../../domain/errors/DomainError';
import { SimulationFlags } from '../../domain/simulation';
import { ChestInput, RoundTableOutput, VoteInput } from '../dtos/GameDTOs';
import { Repositories } from '../ports/IUnitOfWork';
import { PlayerRoster } from './PlayerRoster';

/**
 * Registra os votos validando que votantes e alvos estão ativos. Na revotação de um empate,
 * só os empatados recebem votos e eles não votam.
 */
export function recordVotes(roundTable: RoundTable, roster: PlayerRoster, votes: VoteInput[] = []): void {
  for (const vote of votes) {
    roster.requireActive(vote.voterId);
    roster.requireActive(vote.targetId);
    roundTable.castVote(vote.voterId, vote.targetId, vote.round ?? 1);
  }
  const problem = revoteProblem(roundTable.votes);
  if (problem) throw new DomainError(revoteMessage(problem, roster));
}

function revoteMessage(problem: RevoteProblem, roster: PlayerRoster): string {
  const name = (id: string) => roster.require(id).name;
  switch (problem.kind) {
    case 'NO_TIE':
      return `A revotação (rodada ${problem.round}) só acontece depois de um empate na rodada anterior`;
    case 'TIED_VOTER':
      return `${name(problem.voterId)} empatou e não vota na revotação`;
    case 'UNTIED_TARGET':
      return `Na revotação só ${problem.tiedIds.map(name).join(' e ')} podem receber votos (${name(problem.targetId)} não empatou)`;
  }
}

/** Se houve votos, o banido precisa estar entre os mais votados da última rodada (a mesma apuração do site). */
export function ensureBanishedMatchesVotes(roundTable: RoundTable, banished: Player): void {
  if (roundTable.votes.length === 0) return;
  const { leaders, round } = tally(roundTable.votes);
  if (!leaders.includes(banished.id)) {
    throw new DomainError(`${banished.name} não foi o(a) mais votado(a) na rodada ${round}`);
  }
}

/**
 * Baús do Acaso: só decidem um empate que persistiu (na revotação, ou com todos à mesa empatados),
 * com um baú para cada empatado. O banido é quem abriu o baú vazio.
 */
function settleWithChests(roundTable: RoundTable, roster: PlayerRoster, chests: ChestInput[]): void {
  const tied = persistentTie(
    roundTable.votes,
    roster.active().map((p) => p.id),
  );
  if (tied.length === 0) throw new DomainError('Os Baús do Acaso só decidem um empate que persistiu na revotação');
  const problem = chestProblem(chests, tied);
  if (problem) throw new DomainError(problem);
  roundTable.settleWithChests(chests);
}

export interface Banishment {
  season: Season;
  roundTable: RoundTable;
  roster: PlayerRoster;
  banished: Player;
  votes?: VoteInput[];
  /** O empate persistiu e os Baús do Acaso decidiram. */
  chests?: ChestInput[];
  /**
   * Temporada manual: false = o banido sai sem revelar o papel. A mesa não fica sabendo
   * (o site avisa "não revelado") e a verdade aparece no fim do jogo. Nas simuladas, quem decide é a simulação.
   */
  revealRole?: boolean;
  dayId: string;
}

/**
 * Banido(a) sem revelação: entra na mesma lista da reta final das simuladas (a tela e a crônica avisam
 * que a mesa não soube; o papel aparece quando a temporada termina, e o "voltar" desfaz junto com o resto).
 */
function keepRoleSecret(season: Season, playerId: string): void {
  const flags = season.simState as SimulationFlags;
  season.recordSimState({ ...flags, hiddenRoles: [...(flags.hiddenRoles ?? []), playerId] });
}

/**
 * Poder do Perdão: a mesa termina sem banimento. Os votos (e os baús) contam como numa mesa comum
 * e o perdoado precisa ser o mais votado; ele continua no jogo e o papel não é revelado.
 */
export async function pardon(
  repos: Repositories,
  { roundTable, roster, pardoned, votes, chests }: { roundTable: RoundTable; roster: PlayerRoster; pardoned: Player; votes?: VoteInput[]; chests?: ChestInput[] },
): Promise<RoundTableOutput> {
  recordVotes(roundTable, roster, votes);
  ensureBanishedMatchesVotes(roundTable, pardoned);
  roundTable.pardon(pardoned.id);
  if (chests?.length) settleWithChests(roundTable, roster, chests);
  await repos.roundTables.create(roundTable);
  return { ...roundTable.toJSON(), revealedRole: null };
}

/** Fecha a mesa com um banimento: confere os votos (e os baús), elimina o banido e revela o papel dele (se for revelado). */
export async function banish(repos: Repositories, { season, roundTable, roster, banished, votes, chests, revealRole = true, dayId }: Banishment): Promise<RoundTableOutput> {
  recordVotes(roundTable, roster, votes);
  ensureBanishedMatchesVotes(roundTable, banished);
  roundTable.banish(banished.id);
  if (chests?.length) settleWithChests(roundTable, roster, chests);
  banished.eliminate(PlayerStatus.BANISHED, dayId);
  await repos.players.update(banished);
  await repos.roundTables.create(roundTable);
  const secret = !revealRole && !season.isAutomatic();
  if (secret) {
    keepRoleSecret(season, banished.id);
    await repos.seasons.update(season);
  }
  return { ...roundTable.toJSON(), revealedRole: secret ? null : banished.role };
}
