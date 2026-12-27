import { SimulationEventKind } from '../../../domain/enums';
import { Repositories, IUnitOfWork } from '../../ports/IUnitOfWork';
import { secondPart, STAGE_OF } from '../../services/moments';
import { DomainError } from '../../../domain/errors/DomainError';
import { IUseCase } from '../../contracts/IUseCase';
import { GameStateOutput } from '../../dtos/GameDTOs';
import { loadActiveGame } from '../../services/gameGuards';
import { readGameState } from '../../services/gameState';
import { loadHumanTurn, saveHumanTurn } from '../../services/humanTurn';
import { openMoment, phaseProgress } from '../../services/progress';

const NOWHERE = 'Não há para onde seguir agora: continue quando estiver pronto(a)';

/**
 * Temporadas simuladas: o usuário decide quando seguir para a segunda parte da fase (da chegada para a manhã no
 * castelo; da tarde no castelo para a mesa redonda; da noite no castelo para a torre ou o jantar do Vidente). Jogando,
 * as conversas da nova parte começam do zero, e a tela dela mostra só o que vem depois. Assistindo, vale também da
 * manhã no castelo para a missão, e cada parte é simulada por sua vez.
 */
export class NextMomentUseCase implements IUseCase<{ seasonId: string }, GameStateOutput> {
  constructor(private readonly uow: IUnitOfWork) {}

  execute(input: { seasonId: string }): Promise<GameStateOutput> {
    return this.uow.run(async (repos) => {
      const { season, day, phase } = await loadActiveGame(repos, input.seasonId);
      if (!season.isAutomatic()) throw new DomainError('Os momentos do dia só mudam por aqui nas temporadas simuladas');
      const { watched } = await phaseProgress(repos, season, day, phase, await repos.players.findBySeason(season.id));
      if (!watched) return this.play(repos, input.seasonId);
      if (!watched.next) throw new DomainError(NOWHERE);
      await openMoment(repos, season, day, phase, watched.next);
      return readGameState(repos, season.id);
    });
  }

  private async play(repos: Repositories, seasonId: string): Promise<GameStateOutput> {
    const turn = await loadHumanTurn(repos, seasonId, 'Os momentos do dia só existem nas temporadas simuladas');
    const { season, day, phase, view, memory } = turn;
    if (!view.moment?.next) throw new DomainError(NOWHERE);
    const name = STAGE_OF[phase];
    const key = secondPart(phase);
    if (!name || !key) throw new DomainError('Este momento não tem segunda parte');
    const events = (await repos.simulationEvents.findByDay(day.id)).map((e) => e.toJSON()).filter((e) => e.phase === phase);
    const used = events.filter((e) => e.kind === SimulationEventKind.PLAYER).length;
    memory.stage = { day: day.number, phase, name, offset: used, since: Math.max(0, ...events.map((e) => e.sequence)) };
    await saveHumanTurn(repos, turn, []);
    await openMoment(repos, season, day, phase, key, view.role === 'TRAITOR');
    return readGameState(repos, season.id);
  }
}
