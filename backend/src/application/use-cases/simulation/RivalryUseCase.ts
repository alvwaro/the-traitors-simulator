import { rivalryTargets } from '@traitors/shared';
import { IUseCase } from '../../contracts/IUseCase';
import { IUnitOfWork } from '../../ports/IUnitOfWork';
import { GameStateOutput, RivalryInput } from '../../dtos/GameDTOs';
import { DomainError } from '../../../domain/errors/DomainError';
import { gameRng, playRivalry, Rivalry, SimPlayer } from '../../../domain/simulation';
import { HumanTurn, loadHumanTurn, saveHumanTurn } from '../../services/humanTurn';

/**
 * Modo Jogador, na Rivalidade Mortal: os votos da noite estão entre dois nomes, e o usuário ainda pode mudar isso
 * (declarar o voto, defender, virar a mesa, trocar um nome, pedir calma) ou ficar em silêncio e ir votar.
 */
export class RivalryUseCase implements IUseCase<RivalryInput, GameStateOutput> {
  constructor(private readonly uow: IUnitOfWork) {}

  execute(input: RivalryInput): Promise<GameStateOutput> {
    return this.uow.run(async (repos) => {
      const turn = await loadHumanTurn(repos, input.seasonId, 'A Rivalidade Mortal só espera a sua palavra no modo Jogador');
      const { view, active, human, flags, memory, state, alliances, season } = turn;
      if (view.need !== 'RIVALRY' || !flags.rivalry) throw new DomainError('Nenhum embate espera a sua palavra agora');
      if (flags.rivalry.used.includes(input.move)) throw new DomainError('Você já disse isso nesta mesa');
      const { target, swap } = this.namesOf(input, turn, flags.rivalry);

      const rivalry = structuredClone(flags.rivalry);
      const store = { ...flags, rivalry, human: memory };
      const events = playRivalry({ rng: gameRng, matrix: state.matrix, alliances, store, human, active, move: input.move, target, swap, chaos: season.chaos / 100 });
      return saveHumanTurn(repos, { ...turn, flags: { ...flags, rivalry } }, events);
    });
  }

  /** De quem é a fala: um dos dois nomes e, na troca, quem entra no lugar dele. */
  private namesOf({ move, targetId, swapId }: RivalryInput, { active, human }: HumanTurn, { ids }: Rivalry): { target?: SimPlayer; swap?: SimPlayer } {
    const options = rivalryTargets(move, ids, human.id);
    if (!options.length) return {};
    const target = active.find((p) => p.id === targetId && options.includes(p.id));
    if (!target) throw new DomainError('Escolha um dos dois nomes do embate');
    if (move !== 'SWAP') return { target };
    const swap = active.find((p) => p.id === swapId && p.id !== human.id && !ids.includes(p.id));
    if (!swap) throw new DomainError('Escolha quem entra no lugar: alguém à mesa que ainda não está no embate');
    return { target, swap };
  }
}
