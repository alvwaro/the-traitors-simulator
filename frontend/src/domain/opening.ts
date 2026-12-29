import type { GamePhase } from './enums';
import type { SimulationEventRecord } from './models';

/**
 * As duas aberturas que quem apresenta conduz como uma cena: a chegada e a escolha dos Traidores. A cena vai do começo
 * do momento até a última fala dela; devolve quantos acontecimentos são (0: não há cena).
 */
export function openingLength(story: readonly SimulationEventRecord[], phase: GamePhase | null): number {
  if (phase !== 'ARRIVAL' && phase !== 'TRAITOR_SELECTION') return 0;
  return story.findLastIndex((e) => e.kind === 'HOST') + 1;
}

/** As falas que abrem o momento: quem apresenta fala antes de qualquer outra coisa acontecer. */
export function introLength(story: readonly SimulationEventRecord[]): number {
  const first = story.findIndex((e) => e.kind !== 'HOST');
  return first < 0 ? story.length : first;
}
