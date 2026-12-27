import { DYNAMICS } from '@traitors/shared';
import { CatalogMission, COMMON_EVENTS, Edition, EDITIONS, seerMissionFor } from '../../../domain/simulation';
import { EditionMissionOutput, EditionsOutput } from '../../dtos/EditionDTOs';
import { IUseCase } from '../../contracts/IUseCase';

/** Guia das temporadas: missões, valores e reviravoltas de cada versão do programa (é também o catálogo de missões do roteiro). */
export class ListEditionsUseCase implements IUseCase<void, EditionsOutput> {
  execute(): Promise<EditionsOutput> {
    return Promise.resolve({
      commonEvents: COMMON_EVENTS.map((e) => ({ ...e })),
      editions: EDITIONS.map((e) => ({
        pool: e.pool,
        country: e.country,
        season: e.season,
        label: e.label,
        summary: e.summary,
        currency: e.country === 'UK' ? 'GBP' : 'USD',
        twists: e.twists.map((t) => ({ ...t })),
        missions: missionsOf(e),
      })),
    });
  }
}

/** As missões comuns, a do Vidente (nas temporadas que tiveram o poder) e a do último dia. */
function missionsOf(edition: Edition): EditionMissionOutput[] {
  const seer = DYNAMICS.SEER.pools.includes(edition.pool) ? [seerMissionFor(edition.pool)] : [];
  return [...output('REGULAR', edition.missions), ...output('SEER', seer), ...output('FINALE', edition.finale)];
}

function output(kind: EditionMissionOutput['kind'], missions: readonly CatalogMission[]): EditionMissionOutput[] {
  return missions.map(({ id, key, origin, name, description, prizeAvailable, effects }) => ({ id, key, origin, name, description, prizeAvailable, effects: [...effects], kind }));
}
