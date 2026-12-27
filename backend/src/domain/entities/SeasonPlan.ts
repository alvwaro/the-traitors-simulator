import { completeDynamics, dynamicsProblem, DynamicsInput, givesShields, PlannedMission, SeasonPlan } from '@traitors/shared';
import { ShieldReveal } from '../enums';
import { DomainError } from '../errors/DomainError';
import { finaleById, missionById } from '../simulation/missions/catalog';

export type { DynamicsInput, PlannedMission, SeasonDynamics, SeasonPlan } from '@traitors/shared';

/** O que mudar no roteiro de uma temporada: cada parte que falta fica como está. */
export interface PlanChanges {
  /** As missões, na ordem. Null: voltar às da temporada do programa que serve de base. */
  missions?: readonly PlannedMission[] | null;
  shuffled?: boolean;
  /** A missão do último dia. Null: a da temporada do programa que serve de base. */
  finaleId?: string | null;
  /** Todas as dinâmicas ligadas (as que não vierem ficam desligadas). */
  dynamics?: DynamicsInput;
}

/** As missões vêm do catálogo e não se repetem (a mesma prova, em outra versão do programa, é outra missão). */
function checkedMissions(missions: readonly PlannedMission[]): PlannedMission[] {
  if (!missions.length) throw new DomainError('O roteiro precisa de pelo menos uma missão');
  const seen = new Set<string>();
  return missions.map(({ missionId, shields }) => {
    const mission = missionById(missionId);
    if (!mission) throw new DomainError(`Missão desconhecida: ${missionId}`);
    if (seen.has(missionId)) throw new DomainError(`"${mission.name}" já está no roteiro`);
    seen.add(missionId);
    // Sem escudo em jogo, não há o que expor ou esconder.
    return { missionId, shields: givesShields(mission.effects) ? shields : ShieldReveal.SEASON };
  });
}

/** O roteiro com as mudanças pedidas, conferido contra o catálogo de missões e o registro das dinâmicas. */
export function changePlan(plan: SeasonPlan, changes: PlanChanges): SeasonPlan {
  const { missions = plan.missions, shuffled = plan.shuffled, finaleId = plan.finaleId, dynamics = plan.dynamics } = changes;
  if (finaleId !== null && !finaleById(finaleId)) throw new DomainError(`Missão final desconhecida: ${finaleId}`);
  const problem = dynamicsProblem(dynamics);
  if (problem) throw new DomainError(problem);
  return { missions: missions && checkedMissions(missions), shuffled, finaleId, dynamics: completeDynamics(dynamics) };
}
