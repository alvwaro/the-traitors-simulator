import type { EndgameChoice, HumanAction, RivalryMove } from '../../domain/enums';
import type { GameState, Relationships, RoomId } from '../../domain/models';
import type { IHttpClient } from '../http/HttpClient';

export interface RelationshipPatch {
  fromId: string;
  toId: string;
  trust?: number;
  liking?: number;
  hatred?: number;
  allied?: boolean;
}

/** Decisões do usuário no modo Jogador. */
export interface HumanDecision {
  voteTargetId?: string | null;
  endgameChoice?: EndgameChoice | null;
  murderTargetId?: string | null;
  recruit?: { targetId: string; ultimatum: boolean; victimIfAcceptedId?: string | null } | null;
  offerResponse?: 'ACCEPT' | 'DECLINE' | null;
  victimId?: string | null;
  seerGuestId?: string | null;
  seerAnnouncement?: 'TRUTH' | 'LIE' | 'SECRET' | null;
  coffinIds?: string[] | null;
  /** Missão interativa: a opção escolhida. */
  missionAnswer?: string | null;
  /** Baús do Acaso: o baú que você escolhe (pela ordem das cores). */
  chest?: number | null;
  /** Poder do Perdão: perdoar o mais votado (true) ou deixar o banimento seguir (false). */
  pardon?: boolean | null;
}

/** Temporadas automáticas: simular fases e ver/ajustar relacionamentos. */
export interface ISimulationService {
  /** Simula a fase atual (ou tudo até a final, com untilEnd). No modo Jogador, com as decisões do usuário. */
  simulate(seasonId: string, untilEnd?: boolean, decision?: HumanDecision): Promise<GameState>;
  /** Modo Jogador: o usuário fala com alguém. */
  interact(seasonId: string, targetId: string, action: HumanAction, subjectId?: string | null, allianceId?: string | null): Promise<GameState>;
  /** Modo Jogador: aceitar ou recusar o convite de alguém (para a aliança dele(a) ou para votar junto). */
  answerInvite(seasonId: string, inviterId: string, groupId: string | null, accept: boolean, kind?: 'ALLIANCE' | 'VOTE'): Promise<GameState>;
  /** Modo Jogador com cômodos: seguir para a próxima parte do momento (a mesa redonda, a torre...). */
  nextMoment(seasonId: string): Promise<GameState>;
  /** Modo Jogador com cômodos: ir a um cômodo do castelo (trocar gasta uma das trocas do momento). */
  enterRoom(seasonId: string, roomId: RoomId): Promise<GameState>;
  /** Modo Jogador, na Rivalidade Mortal: uma fala sobre um dos dois nomes (na troca, com quem entra no lugar) ou para a mesa inteira. */
  rivalry(seasonId: string, move: RivalryMove, targetId?: string, swapId?: string): Promise<GameState>;
  relationships(seasonId: string): Promise<Relationships>;
  regenerate(seasonId: string): Promise<Relationships>;
  updateRelationship(seasonId: string, patch: RelationshipPatch): Promise<Relationships>;
}

export class SimulationService implements ISimulationService {
  constructor(private readonly http: IHttpClient) {}

  simulate(seasonId: string, untilEnd = false, decision?: HumanDecision) {
    return this.http.post<GameState>(`/seasons/${seasonId}/simulate`, { untilEnd, decision });
  }

  interact(seasonId: string, targetId: string, action: HumanAction, subjectId?: string | null, allianceId?: string | null) {
    return this.http.post<GameState>(`/seasons/${seasonId}/interactions`, { targetId, action, subjectId, ...(allianceId !== undefined && { allianceId }) });
  }

  answerInvite(seasonId: string, inviterId: string, groupId: string | null, accept: boolean, kind?: 'ALLIANCE' | 'VOTE') {
    return this.http.post<GameState>(`/seasons/${seasonId}/invites`, { inviterId, groupId, accept, ...(kind && { kind }) });
  }

  nextMoment(seasonId: string) {
    return this.http.post<GameState>(`/seasons/${seasonId}/moment`);
  }

  enterRoom(seasonId: string, roomId: RoomId) {
    return this.http.post<GameState>(`/seasons/${seasonId}/room`, { roomId });
  }

  rivalry(seasonId: string, move: RivalryMove, targetId?: string, swapId?: string) {
    return this.http.post<GameState>(`/seasons/${seasonId}/rivalry`, { move, targetId, swapId });
  }

  relationships(seasonId: string) {
    return this.http.get<Relationships>(`/seasons/${seasonId}/relationships`);
  }

  regenerate(seasonId: string) {
    return this.http.post<Relationships>(`/seasons/${seasonId}/relationships/regenerate`);
  }

  updateRelationship(seasonId: string, patch: RelationshipPatch) {
    return this.http.patch<Relationships>(`/seasons/${seasonId}/relationships`, patch);
  }
}
