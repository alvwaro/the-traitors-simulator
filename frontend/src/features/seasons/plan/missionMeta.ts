import { missionEffectLabel } from '../../../domain/labels';
import type { EditionMission } from '../../../domain/models';
import { formatMoney } from '../../../lib/format';

/** Quanto a missão vale (na moeda da temporada, que é como o dinheiro entra no prêmio) e o que ela deixa para a noite. */
export function missionMeta(mission: EditionMission, currency: string, effects = mission.effects): string {
  return [`Até ${formatMoney(mission.prizeAvailable, currency)}`, ...effects.map((effect) => missionEffectLabel[effect])].join(' · ');
}
