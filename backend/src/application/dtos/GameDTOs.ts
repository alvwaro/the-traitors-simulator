import {
  DayPhaseProps,
  DayProps,
  MissionProps,
  PlayerProps,
  PrizeTransactionProps,
  RoundTableProps,
  SeasonProps,
  SeasonWinnerProps,
  SimulationEventProps,
  TraitorMeetingProps,
} from '../../domain/entities';
import { RelationshipProps, Standing } from '../../domain/simulation';
import { EndgameChoice, GamePhase, PlayerRole, PlayerStatus } from '../../domain/enums';
import { HumanAction } from '../../domain/simulation/humanActions';
import type { RivalryMove, RoomId } from '@traitors/shared';

export interface GameStateOutput {
  season: SeasonProps;
  day: number | null;
  phase: GamePhase | null;
  /** O que falta registrar para poder avançar (null = pode avançar). */
  pendingRequirement: string | null;
  /** Temporadas automáticas: a fase atual já foi simulada (mesmo que o jogador não veja o que aconteceu). */
  phaseSimulated: boolean;
  prizePot: number;
  activePlayers: PlayerProps[];
  eliminatedPlayers: PlayerProps[];
  winners: SeasonWinnerProps[];
  /** O que hoje toma o lugar desta fase: o jantar do veneno (torre) ou o Círculo de Fogo (mesa redonda). */
  special: 'DINNER' | 'FIRE_CIRCLE' | null;
  /** Modo Jogador: a situação do usuário (null nos outros modos). */
  /** O momento do dia nas temporadas simuladas (null na manual, antes do início e no fim). */
  moment: DayMoment | null;
  player: PlayerView | null;
  /** Temporada manual: há um registro para desfazer (ou uma fase anterior para onde voltar). */
  canGoBack: boolean;
}

/** O que o jogador humano precisa decidir para a fase atual andar. */
export type PlayerNeed = 'VOTE' | 'REVOTE' | 'FINAL_TABLE' | 'TOWER' | 'OFFER' | 'SEER' | 'SEER_ANNOUNCE' | 'MISSION' | 'FIRE_VOTE' | 'CHEST' | 'PARDON' | 'RIVALRY';

/**
 * Um momento do dia nas temporadas simuladas (ver moments.ts): "Manhã no Castelo"..., o botão de seguir para a segunda
 * parte da fase ("Ir para a mesa redonda"), o texto do "Continuar", desde qual acontecimento da fase a tela mostra
 * (sequência), a trilha do dia e o que vem depois.
 */
export interface DayMoment {
  key: string;
  label: string;
  next: string | null;
  continueLabel: string | null;
  since: number;
  steps: { key: string; label: string }[];
  following: string | null;
}

/** Um cômodo aberto na escolha do jogador; com as dicas ligadas, quantos estão lá e uma voz que dá para reconhecer. */
export interface RoomChoice {
  id: RoomId;
  /** Quantas pessoas estão lá (null sem dicas). */
  count: number | null;
  /** A voz reconhecida da porta (null sem dicas). */
  voiceId: string | null;
}

export interface PlayerView {
  playerId: string;
  name: string;
  imageUrl: string | null;
  role: PlayerRole;
  status: PlayerStatus;
  isActive: boolean;
  /** Sem máscara: eliminado(a) ou temporada encerrada, o usuário assiste a tudo. */
  spectator: boolean;
  interactionLimit: number;
  interactionsLeft: number;
  /** Pode conversar agora (momento de conversa; no café, só depois de saber quem morreu). */
  canTalk: boolean;
  /** Pode conversar só com os outros traidores (na torre). */
  towerTalk: boolean;
  /** O que dá para dizer neste momento (na chegada, só primeiras impressões; na torre, só o plano da noite). */
  allowedActions: string[];
  need: PlayerNeed | null;
  /** Cena interativa parada (missão, jantar ou Círculo de Fogo): a pergunta da vez e o que já aconteceu até ela. */
  mission: { prompt: string; playerIds: string[]; options: { id: string; label: string; playerId?: string }[]; preview: { kind: string; tone: string | null; text: string; playerIds: string[] }[] } | null;
  pendingOffer: { ultimatum: boolean } | null;
  canRecruit: boolean;
  canUltimatum: boolean;
  fellowTraitorIds: string[];
  /** Os únicos que podem morrer esta noite: masmorra, Círculo de Fogo... (só para traidores). */
  dungeonIds: string[];
  /** Na torre: o que cada parceiro pretende e por quê. */
  towerIntents: TowerIntent[];
  /** Acusações/defesas que o tempo provou certas ou erradas (vira credibilidade). */
  record: { hits: number; misses: number };
  /** Empate na votação: em quem dá para votar na revotação (quem empatou não vota). */
  tiedIds: string[];
  /** Reta final: 'TABLE' = a última mesa redonda (voto simples); 'FIRE' = o Fogo da Verdade. */
  finalStage: 'TABLE' | 'FIRE' | null;
  /** Você é o(a) Vidente e ainda não escolheu com quem jantar esta noite. */
  seerPending: boolean;
  /** O que você descobriu como Vidente (e se já contou no café). */
  seer: { guestId: string; role: PlayerRole; announced: boolean } | null;
  /** Noite dos caixões (traidor): escolha três nomes e qual caixão será pregado. */
  coffinNight: boolean;
  /**
   * Convites esperando resposta neste momento: para aliança (quem convidou, para qual aliança e quem já está nela)
   * ou para votar junto na mesa de hoje (em quem).
   */
  invites: { kind: 'ALLIANCE' | 'VOTE'; fromId: string; groupId: string | null; memberIds: string[]; targetId?: string }[];
  /** As alianças do jogador, cada uma um grupo (sem ele na lista). */
  alliances: { id: string; memberIds: string[] }[];
  /** Todos os aliados, somando as alianças. */
  allyIds: string[];
  /** O momento do dia em que o jogador está (cada um é uma tela). */
  moment: DayMoment | null;
  /** Baús do Acaso com você entre os empatados: quantos baús há e quais já têm dono (a ordem é a das cores). */
  chestPick: { total: number; taken: { chest: number; playerId: string }[] } | null;
  /** Poder do Perdão nas suas mãos: o mais votado, que você pode perdoar. */
  pardon: { targetId: string } | null;
  /**
   * Rivalidade Mortal, antes dos votos: os dois nomes em que eles vão cair, quantas falas você ainda tem, as que já
   * usou e em quem declarou o voto. null sem embate (ou se alguém acalmou a mesa).
   */
  rivalry: { ids: string[]; playsLeft: number; used: RivalryMove[]; declaredId: string | null } | null;
  /** Hoje você tem o Poder do Perdão (ganhou nos espantalhos e a mesa ainda não aconteceu). */
  holdsPardon: boolean;
  /**
   * Cômodos do castelo (se a temporada tiver): os abertos, onde você está, quem está com você e quantas
   * trocas de cômodo ainda restam neste momento. null fora dos momentos de conversa (e na torre).
   */
  rooms: { open: RoomChoice[]; currentId: RoomId | null; hereIds: string[]; movesLeft: number } | null;
}

/** Modo Jogador: resposta a um convite para aliança. */
export interface AnswerInviteInput {
  seasonId: string;
  inviterId: string;
  /** A aliança do convite (null = aliança nova a dois). */
  groupId?: string | null;
  /** Convite para aliança (padrão) ou para votar junto na mesa de hoje. */
  kind?: 'ALLIANCE' | 'VOTE';
  accept: boolean;
}

/** Anotações livres da fase atual (interações na chegada, café da manhã etc). */
export interface RegisterPhaseNotesInput {
  seasonId: string;
  notes: string | null;
}

export interface SelectTraitorsInput {
  seasonId: string;
  traitorIds: string[];
}

export interface RegisterMissionInput {
  seasonId: string;
  /** Opcional: sem nome vira "Missão 01", "Missão 02"... na ordem da temporada. */
  name?: string | null;
  description?: string | null;
  prizeEarned: number;
  prizeAvailable?: number | null;
  shieldedPlayerIds: string[];
  /** Escudos (dentre os de shieldedPlayerIds) que ficam escondidos: aparecem como "?" ou, na simulação, foram guardados em segredo. */
  hiddenShieldPlayerIds?: string[];
  /** Simulação: os escudos desta missão ficaram misteriosos. */
  shieldsHidden?: boolean;
}

export interface MissionOutput extends MissionProps {
  prizeEarned: number;
}

export interface VoteInput {
  voterId: string;
  targetId: string;
  round?: number; // 2+ = revotação por empate
}

/**
 * Um dos Baús do Acaso, já aberto: o número do baú (0 = cinza-azulado, 1 = vinho... na ordem das cores),
 * quem ficou com ele e se estava vazio. Quem abriu o vazio é o banido.
 */
export interface ChestInput {
  chest: number;
  playerId: string;
  empty: boolean;
}

export interface RegisterRoundTableInput {
  seasonId: string;
  /** Quem foi banido (null só quando o Poder do Perdão salvou o mais votado: veja pardonedPlayerId). */
  banishedPlayerId: string | null;
  /** Poder do Perdão (simulação): o mais votado foi perdoado e ninguém sai nesta mesa. */
  pardonedPlayerId?: string | null;
  votes?: VoteInput[]; // opcional: dá pra registrar só o banido
  /** Empate que persistiu na revotação, decidido pelos Baús do Acaso. */
  chests?: ChestInput[];
  /** False: o banido sai sem revelar se era Traidor(a) ou Fiel (o papel só aparece no fim do jogo). Padrão: revela. */
  revealRole?: boolean;
  notes?: string | null;
}

export interface RoundTableOutput extends RoundTableProps {
  /** Papel revelado do banido (null quando ninguém saiu ou quando ele saiu sem revelar). */
  revealedRole: PlayerRole | null;
  /** Saiu sem revelar o papel: continua marcado depois do fim, quando o papel já aparece. */
  roleKeptSecret?: boolean;
}

export interface RegisterTraitorsMeetingInput {
  seasonId: string;
  murderTargetId?: string | null; // o resultado (escudo) é calculado pelo sistema
  /** Assassinato à vista de todos (taça envenenada): o escudo não protege. */
  plainSight?: boolean;
  recruitment?: {
    targetId: string;
    accepted: boolean;
    isUltimatum?: boolean;
  } | null;
  notes?: string | null;
}

export interface RegisterEndgameRoundTableInput {
  seasonId: string;
  endgameVotes: { voterId: string; choice: EndgameChoice }[];
  // Se não for unânime em END_GAME, há novo banimento:
  banishedPlayerId?: string | null;
  votes?: VoteInput[];
  /** Empate que persistiu na revotação do banimento, decidido pelos Baús do Acaso. */
  chests?: ChestInput[];
  /** False: o banido sai sem revelar o papel (só aparece no fim do jogo). Padrão: revela. */
  revealRole?: boolean;
  notes?: string | null;
}

export interface DayHistory {
  day: DayProps;
  phases: DayPhaseProps[];
  missions: MissionOutput[];
  roundTables: RoundTableOutput[];
  traitorsMeeting: TraitorMeetingProps | null;
  /** Narrativa da simulação automática (vazia nas temporadas manuais). */
  events: SimulationEventProps[];
}

export interface SeasonHistoryOutput {
  season: SeasonProps;
  prizePot: number;
  players: PlayerProps[];
  prizeTransactions: PrizeTransactionProps[];
  winners: SeasonWinnerProps[];
  days: DayHistory[];
}

export interface SimulateInput {
  seasonId: string;
  /** Simula e avança fase após fase até a revelação final. */
  untilEnd?: boolean;
  /** Modo Jogador: o que o usuário decidiu para esta fase. */
  decision?: HumanDecision;
}

export interface HumanDecision {
  /** Mesa redonda e mesa final: em quem vota. */
  voteTargetId?: string | null;
  /** Mesa final: encerrar ou banir de novo. */
  endgameChoice?: EndgameChoice | null;
  /** Torre (traidor): quem assassinar. */
  murderTargetId?: string | null;
  /** Torre (traidor): recrutar em vez de assassinar. */
  recruit?: { targetId: string; ultimatum: boolean; victimIfAcceptedId?: string | null } | null;
  /** Resposta ao convite dos traidores. */
  offerResponse?: 'ACCEPT' | 'DECLINE' | null;
  /** Ultimato aceito: a vítima que o usuário escolhe junto com quem o recrutou. */
  victimId?: string | null;
  /** Vidente: com quem jantar esta noite. */
  seerGuestId?: string | null;
  /** Vidente, no café: contar a verdade, mentir ou guardar segredo. */
  seerAnnouncement?: 'TRUTH' | 'LIE' | 'SECRET' | null;
  /** Noite dos caixões (traidor): os três nomes (a vítima, murderTargetId, é um deles). */
  coffinIds?: string[] | null;
  /** Missão interativa: a opção escolhida para a pergunta da vez. */
  missionAnswer?: string | null;
  /** Baús do Acaso com o jogador entre os empatados: o baú que ele escolhe (pela ordem das cores). */
  chest?: number | null;
  /** Poder do Perdão nas mãos do jogador: perdoar o(a) mais votado(a) (true) ou deixar o banimento seguir (false). */
  pardon?: boolean | null;
}

export interface InteractInput {
  seasonId: string;
  targetId: string;
  action: HumanAction;
  /** De quem se fala (convencer, perguntar sobre, torre). */
  subjectId?: string | null;
  /** Aliança: para qual das suas alianças chamar (null = uma aliança nova, só vocês dois). */
  allianceId?: string | null;
}

/** Rivalidade Mortal: o que o jogador diz (sobre qual dos dois nomes e, na troca, quem entra no lugar). */
export interface RivalryInput {
  seasonId: string;
  move: RivalryMove;
  targetId?: string | null;
  swapId?: string | null;
}

/** Modo Jogador com cômodos: o cômodo aonde o jogador vai. */
export interface EnterRoomInput {
  seasonId: string;
  roomId: RoomId;
}

/** O que um parceiro traidor quer fazer esta noite (visto na torre pelo jogador traidor). */
export interface TowerIntent {
  traitorId: string;
  targetId: string;
  /** Motivo em palavras ("está desconfiando de nós"...). */
  reason: string;
  /** Combinado com o jogador. */
  pledged: boolean;
}

export interface RelationshipsOutput {
  relationships: RelationshipProps[];
  standings: Standing[];
}

export interface UpdateRelationshipInput {
  seasonId: string;
  fromId: string;
  toId: string;
  trust?: number;
  liking?: number;
  hatred?: number;
  /** Aliança vale nos dois sentidos. */
  allied?: boolean;
}
