import { Repositories } from '../../ports/IUnitOfWork';
import { RegisterRoundTableInput, RoundTableOutput } from '../../dtos/GameDTOs';
import { RoundTable } from '../../../domain/entities';
import { GamePhase, RoundTableKind } from '../../../domain/enums';
import { DomainError } from '../../../domain/errors/DomainError';
import { loadActiveGame } from '../../services/gameGuards';
import { PlayerRoster } from '../../services/PlayerRoster';
import { banish, pardon } from '../../services/roundTableVotes';
import { UndoableRecord } from '../../services/undo';

/**
 * Mesa redonda do dia (2+): votos opcionais e o banido, que tem o papel revelado (ou sai sem revelar, se pedido).
 * Empate que persistiu na revotação: os Baús do Acaso podem decidir (o banido é quem abriu o vazio).
 * Poder do Perdão (simulação): o mais votado é perdoado e a mesa termina sem banimento.
 */
export class RegisterRoundTableUseCase extends UndoableRecord<RegisterRoundTableInput, RoundTableOutput> {
  protected readonly undoLabel = 'Registro da mesa redonda';

  async record(repos: Repositories, input: RegisterRoundTableInput): Promise<RoundTableOutput> {
    const { season, day } = await loadActiveGame(repos, input.seasonId, GamePhase.ROUND_TABLE);
    const existing = await repos.roundTables.findByDay(day.id);
    if (existing.some((t) => t.kind === RoundTableKind.REGULAR)) {
      throw new DomainError('A mesa redonda de hoje já foi registrada');
    }

    const roster = await PlayerRoster.load(repos, season.id);
    const roundTable = RoundTable.create({ dayId: day.id, kind: RoundTableKind.REGULAR, sequence: existing.length + 1, notes: input.notes });
    if (input.pardonedPlayerId) {
      if (input.banishedPlayerId) throw new DomainError('Quem foi perdoado(a) não é banido(a): a mesa termina sem banimento');
      return pardon(repos, { roundTable, roster, pardoned: roster.requireActive(input.pardonedPlayerId), votes: input.votes, chests: input.chests });
    }
    if (!input.banishedPlayerId) throw new DomainError('Escolha quem foi banido(a)');
    const banished = roster.requireActive(input.banishedPlayerId);
    return banish(repos, { season, roundTable, roster, banished, votes: input.votes, chests: input.chests, revealRole: input.revealRole, dayId: day.id });
  }
}
