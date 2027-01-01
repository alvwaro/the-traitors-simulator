import { AnswerInviteUseCase } from '../../../application/use-cases/simulation/AnswerInviteUseCase';
import { EnterRoomUseCase } from '../../../application/use-cases/simulation/EnterRoomUseCase';
import { NextMomentUseCase } from '../../../application/use-cases/simulation/NextMomentUseCase';
import { GetRelationshipsUseCase } from '../../../application/use-cases/simulation/GetRelationshipsUseCase';
import { InteractUseCase } from '../../../application/use-cases/simulation/InteractUseCase';
import { RegenerateRelationshipsUseCase } from '../../../application/use-cases/simulation/RegenerateRelationshipsUseCase';
import { RivalryUseCase } from '../../../application/use-cases/simulation/RivalryUseCase';
import { SimulatePhaseUseCase } from '../../../application/use-cases/simulation/SimulatePhaseUseCase';
import { UpdateRelationshipUseCase } from '../../../application/use-cases/simulation/UpdateRelationshipUseCase';
import { endpoint, Handlers, RoutesOf } from '../endpoint';
import { interactBody, inviteAnswerBody, rivalryBody, roomBody, seasonIdParams, simulateBody, updateRelationshipBody } from '../validators/schemas';

export interface SimulationUseCases {
  simulate: SimulatePhaseUseCase;
  interact: InteractUseCase;
  answerInvite: AnswerInviteUseCase;
  enterRoom: EnterRoomUseCase;
  nextMoment: NextMomentUseCase;
  rivalry: RivalryUseCase;
  relationships: GetRelationshipsUseCase;
  updateRelationship: UpdateRelationshipUseCase;
  regenerate: RegenerateRelationshipsUseCase;
}

/** Simulação automática e modo Jogador: simular fases, conversar, andar pelos cômodos, entrar num embate, responder convites e ver/ajustar relacionamentos. */
export function simulationController(s: SimulationUseCases): Handlers<RoutesOf<'simulation'>> {
  const params = seasonIdParams;
  return {
    'simulation.simulate': endpoint(s.simulate, { params, body: simulateBody }),
    'simulation.interact': endpoint(s.interact, { params, body: interactBody }),
    'simulation.answerInvite': endpoint(s.answerInvite, { params, body: inviteAnswerBody }),
    'simulation.room': endpoint(s.enterRoom, { params, body: roomBody }),
    'simulation.moment': endpoint(s.nextMoment, { params }),
    'simulation.rivalry': endpoint(s.rivalry, { params, body: rivalryBody }),
    'simulation.relationships': endpoint(s.relationships, { params }),
    'simulation.updateRelationship': endpoint(s.updateRelationship, { params, body: updateRelationshipBody }),
    'simulation.regenerate': endpoint(s.regenerate, { params }),
  };
}
