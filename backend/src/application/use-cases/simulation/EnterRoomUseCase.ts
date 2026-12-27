import { RoomId } from '@traitors/shared';
import { IUseCase } from '../../contracts/IUseCase';
import { IUnitOfWork } from '../../ports/IUnitOfWork';
import { EnterRoomInput, GameStateOutput } from '../../dtos/GameDTOs';
import { DomainError } from '../../../domain/errors/DomainError';
import { GamePhase, PhraseTone, SimulationEventKind } from '../../../domain/enums';
import { gameRng, idsFor, isFireCircleDay, NarratedEvent, overhear, pactTarget, peopleIn, pickOne, SimPlayer, tellHuman, VOTE_PROPOSALS } from '../../../domain/simulation';
import { HumanTurn } from '../../services/humanTurn';
import { loadHumanTurn, saveHumanTurn } from '../../services/humanTurn';
import { roomsNow } from '../../services/playerView';

/**
 * Modo Jogador com os cômodos do castelo: o jogador vai a um cômodo antes de conversar (e só fala com quem
 * está lá). Entrar no primeiro é livre; trocar de cômodo gasta uma das trocas do momento. Na primeira entrada,
 * a distribuição de todos pelos cômodos fica guardada até o fim do momento.
 * Ao entrar: alguém que gosta do jogador pode contar o que falaram dele em outro cômodo; ele pode pegar uma
 * conversa no meio; e, antes da mesa redonda, alguém pode chamá-lo para votar junto.
 */
export class EnterRoomUseCase implements IUseCase<EnterRoomInput, GameStateOutput> {
  constructor(private readonly uow: IUnitOfWork) {}

  execute(input: EnterRoomInput): Promise<GameStateOutput> {
    return this.uow.run(async (repos) => {
      const turn = await loadHumanTurn(repos, input.seasonId, 'Os cômodos só existem no modo Jogador');
      const { season, day, phase, view, active, human, flags, memory } = turn;
      if (!season.dynamics.ROOMS) throw new DomainError('Os cômodos do castelo estão desligados nesta temporada');
      const rooms = view.rooms;
      if (!rooms) throw new DomainError('Agora não dá para andar pelo castelo');
      if (!rooms.open.some((r) => r.id === input.roomId)) throw new DomainError('Esse cômodo está fechado neste momento');
      if (rooms.currentId === input.roomId) throw new DomainError('Você já está nesse cômodo');
      if (rooms.currentId && rooms.movesLeft <= 0) throw new DomainError('Você não pode mais trocar de cômodo neste momento');

      flags.rooms = roomsNow(season, day.number, phase, active.filter((p) => p.id !== human.id));
      const moves = memory.room?.day === day.number && memory.room.phase === phase ? memory.room.moves + (rooms.currentId ? 1 : 0) : 0;
      memory.room = { day: day.number, phase, roomId: input.roomId as RoomId, moves };
      const inside = peopleIn(flags.rooms, input.roomId as RoomId)
        .map((id) => active.find((p) => p.id === id))
        .filter((p): p is SimPlayer => !!p);
      return saveHumanTurn(repos, turn, this.atTheDoor(turn, inside, input.roomId as RoomId));
    });
  }

  /** O que acontece ao entrar: uma fofoca contada, uma conversa pega no meio e, antes da mesa, um convite de voto. */
  private atTheDoor(turn: HumanTurn, inside: SimPlayer[], room: RoomId): NarratedEvent[] {
    const { state, flags, human, day, phase, active, memory } = turn;
    const events: NarratedEvent[] = [];
    const told = tellHuman(gameRng, state.matrix, flags, inside, human, day.number);
    if (told) events.push(told);
    else {
      const caught = overhear(gameRng, state.matrix, flags, inside, active, human, { day: day.number, phase, room });
      if (caught) events.push(caught);
    }
    if (phase === GamePhase.ROUND_TABLE && !isFireCircleDay(flags, day.number) && memory.votePledge?.day !== day.number && !(memory.invites ?? []).some((i) => i.kind === 'VOTE' && i.day === day.number)) {
      const npcs = active.filter((p) => p.id !== human.id);
      for (const npc of inside) {
        const f = state.matrix.get(npc.id, human.id);
        if (f.trust < 55 || f.liking < 50 || f.hatred >= 35) continue;
        const plan = pactTarget(state.matrix, npc, npcs, flags.feuds ?? []);
        if (!plan || state.matrix.isAllied(human.id, plan.target.id)) continue;
        memory.invites = [...(memory.invites ?? []), { kind: 'VOTE', fromId: npc.id, groupId: null, memberIds: [npc.id], targetId: plan.target.id, day: day.number, phase }];
        const text = pickOne(gameRng, VOTE_PROPOSALS)!;
        events.push({ kind: SimulationEventKind.REACTION, tone: PhraseTone.STRATEGY, text, playerIds: idsFor(text, [npc, human, plan.target]), isPrivate: true });
        break;
      }
    }
    return events;
  }
}
