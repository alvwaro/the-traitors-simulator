import { PhraseProps, Day, Season } from '../../domain/entities';
import { gameRng, Rng, SimulationEngine, SimulationFlags } from '../../domain/simulation';
import { Repositories } from '../ports/IUnitOfWork';
import { presenterOf } from './hosting';
import { activeSim, moneyFormatter, SimulationState } from './simulation';

/** O motor da simulação com tudo que a temporada escolheu: a loucura, as dinâmicas e quem apresenta. */
export function engineFor(
  season: Season,
  day: Day,
  state: SimulationState,
  flags: SimulationFlags,
  { rng = gameRng, phrases = [] }: { rng?: Rng; phrases?: PhraseProps[] } = {},
): SimulationEngine {
  return new SimulationEngine({
    rng,
    matrix: state.matrix,
    everyone: state.sim,
    activeIds: activeSim(state).map((p) => p.id),
    phrases,
    money: moneyFormatter(season.currency),
    day: day.number,
    chaos: season.chaos / 100,
    flags,
    humanId: state.players.find((p) => p.isHuman)?.id,
    dynamics: season.dynamics,
    presenter: presenterOf(season),
  });
}

/** As falas da biblioteca, sempre na mesma ordem (com a mesma semente, o sorteio dá as mesmas falas). */
export async function libraryPhrases(repos: Repositories): Promise<PhraseProps[]> {
  return (await repos.phrases.findAll()).map((p) => p.toJSON()).sort((a, b) => a.id.localeCompare(b.id));
}
