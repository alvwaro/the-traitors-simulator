import type {
  EndgameChoice,
  GamePhase,
  HumanAction,
  HumanRole,
  MurderOutcome,
  PhrasePhase,
  PhraseTone,
  PlayerRole,
  PlayerStatus,
  PrizeTransactionType,
  RecruitmentOutcome,
  RivalryMove,
  RoundTableKind,
  SeasonMode,
  SeasonStatus,
  SimulationEventKind,
} from './enums';
import type { BehaviorEffects, CharacterStats, HostProfile, MissionEffect, MissionPool, PublicationArea, PublicationCountry, PublicationKind, RoomId, SeasonPlan, UserRole } from '@traitors/shared';

// Tipos que o backend define igual (kernel compartilhado).
export type { BehaviorEffects, CharacterStats, HostProfile, MissionEffect, MissionPool, PublicationArea, PublicationCountry, PublicationKind, RoomId, SeasonPlan, UserRole } from '@traitors/shared';

// Formatos devolvidos pela API (datas chegam como string ISO).

/** Quem apresenta uma temporada: a ficha da biblioteca como estava ao ser escolhida. */
export interface SeasonHost extends HostProfile {
  id: string;
}

/** Apresentador(a) da biblioteca. */
export interface Host extends SeasonHost {
  createdAt: string;
}

export interface CharacterPhoto {
  url: string;
  /** Legenda curta, como "EUA · 4ª temporada". */
  label: string | null;
}

/** Papel do participante numa temporada do programa (spoiler). */
export type ParticipantRole = 'FAITHFUL' | 'TRAITOR' | 'RECRUITED';

/** Uma temporada de The Traitors em que o participante real esteve. */
export interface ParticipantSeason {
  label: string;
  /** Temporada oficial publicada no site que corresponde a esta (a página mostra o cartão dela). */
  publicationId: string | null;
  role: ParticipantRole | null;
  roleDetail: string | null;
  fate: string | null;
  placement: string | null;
  shieldWins: number | null;
  episodes: number | null;
}

/** Página de informações do participante (temporadas oficiais). */
export interface ParticipantProfile {
  wikiUrl: string | null;
  seasons: ParticipantSeason[];
  otherShows: string[];
}

export interface Character {
  id: string;
  name: string;
  imageUrl: string | null;
  /** Fotos extras; cada cast pode usar uma delas. */
  photos?: CharacterPhoto[];
  behaviorIds: string[];
  profile?: ParticipantProfile | null;
  createdAt: string;
}

/** A página do participante, como a API devolve. */
export interface Participant {
  id: string;
  name: string;
  imageUrl: string | null;
  photos: CharacterPhoto[];
  profile: ParticipantProfile | null;
  canEdit: boolean;
}

export interface Behavior {
  id: string;
  name: string;
  description: string | null;
  effects: BehaviorEffects;
  createdAt: string;
}

export interface Cast {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  characterIds: string[];
  characters: Character[];
  createdAt: string;
}

export interface User {
  id: string;
  username: string;
  role: UserRole;
}

/** Comportamento guardado pelo conteúdo dentro de uma publicação. */
export interface PublishedBehavior {
  name: string;
  description: string | null;
  effects: BehaviorEffects;
}

export interface PublishedCharacter {
  /** Identifica o personagem dentro da publicação. */
  key: string;
  name: string;
  imageUrl: string | null;
  behaviors: PublishedBehavior[];
  /** Temporadas: o personagem de origem (a página do participante, nas oficiais). */
  characterId?: string | null;
}

/** As configurações de uma temporada publicada: quem copia a temporada recebe as mesmas. */
export interface PublishedSeason {
  mode: SeasonMode;
  chaos: number;
  /** A temporada do programa que ela reproduz. */
  missionPool: MissionPool;
  /** As missões e as dinâmicas dela. */
  plan: SeasonPlan;
  interactionLimit: number;
  currency: string;
  initialPrizePot: number;
  maxPrizePot: number | null;
  drama?: boolean;
  showPhrases?: boolean;
  /** Quem apresenta (null: ninguém). */
  host?: HostProfile | null;
}

/** Algo publicado numa área pública: sempre uma cópia do momento da publicação. */
export interface Publication {
  id: string;
  kind: PublicationKind;
  area: PublicationArea;
  /** Temporadas oficiais: EUA ou Reino Unido. */
  country: PublicationCountry | null;
  publisherId: string | null;
  publisherName: string | null;
  /** De onde veio (null se a origem foi apagada). */
  seasonId: string | null;
  castId: string | null;
  characterId: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  /** O elenco: o cast, o personagem ou os participantes da temporada. */
  snapshot: {
    characters: PublishedCharacter[];
    relationships: { fromKey: string; toKey: string; trust: number; liking: number; hatred: number; allied: boolean }[];
  };
  /** Temporadas: as configurações quando foi publicada. */
  season: PublishedSeason | null;
  publishedAt: string;
}

/** Resultado de copiar uma publicação para a biblioteca. */
export interface CopyResult {
  kind: PublicationKind;
  cast: Cast | null;
  character: Character | null;
}

export interface Season {
  id: string;
  name: string;
  castId: string | null;
  mode: SeasonMode;
  /** Loucura, de 0 a 100. */
  chaos: number;
  /** A temporada do programa que serve de base para o roteiro. */
  missionPool: MissionPool;
  /** O roteiro: as missões, uma a uma, e as dinâmicas (poderes, reviravoltas e acontecimentos). */
  plan: SeasonPlan;
  /** Modo Jogador: conversas por momento. */
  interactionLimit: number;
  /** Modo Jogador: os acontecimentos de cada momento aparecem um de cada vez. */
  drama?: boolean;
  /** Falas da biblioteca de frases na narrativa (desligado: foco nas eliminações). */
  showPhrases?: boolean;
  /** O banco de personagens: quem pode entrar no meio do jogo (Convidado Surpresa). */
  reserveIds?: string[];
  /** Modo Jogador: o papel que o usuário pediu, ou o sorteio. */
  humanRole?: HumanRole;
  /** Quem apresenta a temporada (null: ninguém). */
  host?: SeasonHost | null;
  status: SeasonStatus;
  currentDay: number | null;
  currentPhase: GamePhase | null;
  currency: string;
  initialPrizePot: number;
  maxPrizePot: number | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** Quem criou (compare com o usuário logado para saber se é da Minha Área). */
  ownerId: string | null;
}

export interface Player {
  id: string;
  seasonId: string;
  characterId: string | null;
  /** O participante controlado pelo usuário (modo Jogador). */
  isHuman: boolean;
  name: string;
  imageUrl: string | null;
  behaviorIds: string[];
  role: PlayerRole;
  isOriginalTraitor: boolean;
  status: PlayerStatus;
  eliminatedDayId: string | null;
  createdAt: string;
  /** Banido(a) na reta final sem revelar o papel à mesa (o papel só aparece no fim do jogo). */
  roleHidden?: boolean;
  /** Você também não sabe o papel (modo Jogador, ainda no jogo). */
  roleUnknown?: boolean;
}

export interface SeasonDetails extends Season {
  prizePot: number;
  players: Player[];
}

export interface Winner {
  seasonId: string;
  playerId: string;
  prizeShare: number;
}

export interface GameState {
  season: Season;
  day: number | null;
  phase: GamePhase | null;
  pendingRequirement: string | null;
  /** A fase atual já foi simulada (vale mesmo quando o jogador não pode ver o que aconteceu). */
  phaseSimulated: boolean;
  prizePot: number;
  activePlayers: Player[];
  eliminatedPlayers: Player[];
  winners: Winner[];
  /** O que hoje toma o lugar desta fase: o jantar do veneno ou o Círculo de Fogo. */
  special?: 'DINNER' | 'FIRE_CIRCLE' | null;
  /** Temporadas simuladas: o momento do dia (cada um é uma tela). */
  moment?: DayMoment | null;
  /** Modo Jogador: a situação do usuário. */
  player: PlayerView | null;
  /** Temporada manual: há um registro para desfazer (ou uma fase anterior para onde voltar). */
  canGoBack: boolean;
}

export type PlayerNeed = 'VOTE' | 'REVOTE' | 'FINAL_TABLE' | 'TOWER' | 'OFFER' | 'SEER' | 'SEER_ANNOUNCE' | 'MISSION' | 'FIRE_VOTE' | 'CHEST' | 'PARDON' | 'RIVALRY';

/** Um cômodo aberto na escolha do jogador; com as dicas, quantos estão lá e uma voz que dá para reconhecer. */
export interface RoomChoice {
  id: RoomId;
  count: number | null;
  voiceId: string | null;
}

/** Cena interativa (missão, jantar ou Círculo de Fogo) parada numa escolha do jogador. */
export interface PendingMissionView {
  /** Enunciado com {user}, {user1}... na ordem de playerIds. */
  prompt: string;
  playerIds: string[];
  /** Opções; as que têm playerId são pessoas (mostradas pelo retrato). */
  options: { id: string; label: string; playerId?: string }[];
  /** O que já aconteceu na missão até a pergunta. */
  preview: { kind: SimulationEventKind; tone: PhraseTone | null; text: string; playerIds: string[] }[];
}

export interface PlayerView {
  playerId: string;
  name: string;
  imageUrl: string | null;
  role: PlayerRole;
  status: PlayerStatus;
  isActive: boolean;
  /** Eliminado(a) ou temporada encerrada: vê tudo, como quem assiste ao episódio. */
  spectator: boolean;
  interactionLimit: number;
  interactionsLeft: number;
  canTalk: boolean;
  /** Na torre: só dá para falar com os outros traidores. */
  towerTalk: boolean;
  /** O que dá para dizer neste momento. */
  allowedActions: HumanAction[];
  need: PlayerNeed | null;
  mission: PendingMissionView | null;
  pendingOffer: { ultimatum: boolean } | null;
  canRecruit: boolean;
  canUltimatum: boolean;
  fellowTraitorIds: string[];
  dungeonIds: string[];
  /** Na torre: o que cada parceiro pretende e por quê. */
  towerIntents: { traitorId: string; targetId: string; reason: string; pledged: boolean }[];
  /** Acusações/defesas que o tempo provou certas ou erradas. */
  record: { hits: number; misses: number };
  /** Empate na votação: em quem dá para votar na revotação. */
  tiedIds: string[];
  /** Reta final: a última mesa redonda (voto simples) ou o Fogo da Verdade. */
  finalStage: 'TABLE' | 'FIRE' | null;
  /** Você é o(a) Vidente e ainda não escolheu com quem jantar. */
  seerPending: boolean;
  /** O que você descobriu como Vidente. */
  seer: { guestId: string; role: PlayerRole; announced: boolean } | null;
  /** Noite dos caixões (traidor): três nomes e qual caixão será pregado. */
  coffinNight: boolean;
  /**
   * Convites esperando resposta: para aliança (quem chamou, para qual aliança, null = nova a dois, e quem já está nela)
   * ou para votar junto na mesa de hoje (em quem). Registros antigos não têm `kind` (são de aliança).
   */
  invites: { kind?: 'ALLIANCE' | 'VOTE'; fromId: string; groupId: string | null; memberIds: string[]; targetId?: string }[];
  /** Suas alianças, cada uma um grupo (sem você na lista). */
  alliances: { id: string; memberIds: string[] }[];
  /** Todos os seus aliados, somando as alianças. */
  allyIds: string[];
  /** Baús do Acaso com você entre os empatados: quantos baús há e quais já têm dono. */
  chestPick?: { total: number; taken: { chest: number; playerId: string }[] } | null;
  /** O Poder do Perdão nas suas mãos: o mais votado, que você pode perdoar. */
  pardon?: { targetId: string } | null;
  /** Hoje você tem o Poder do Perdão (a mesa redonda ainda não aconteceu). */
  holdsPardon?: boolean;
  /** Rivalidade Mortal: os dois nomes em que os votos desta noite vão cair, as suas falas e em quem você declarou o voto. */
  rivalry?: { ids: string[]; playsLeft: number; used: RivalryMove[]; declaredId: string | null } | null;
  /** O momento do dia em que você está. */
  moment?: DayMoment | null;
  /** Cômodos do castelo: os abertos, onde você está, quem está com você e as trocas que restam. */
  rooms?: { open: RoomChoice[]; currentId: RoomId | null; hereIds: string[]; movesLeft: number } | null;
}

/**
 * Um momento do dia: Café da Manhã, Manhã no Castelo, Missão, Tarde no Castelo,
 * Mesa Redonda, Noite no Castelo, Torre dos Traidores (no primeiro dia, Chegada, Tarde no Castelo, Escolha dos
 * Traidores...). Cada um é uma tela com só o que é dele.
 */
export interface DayMoment {
  key: string;
  label: string;
  /** Botão para a segunda parte da fase, quando é você quem decide seguir ("Ir para a mesa redonda"). */
  next: string | null;
  /** O texto do "Continuar" neste momento ("Ir para a missão", "Ir dormir"). */
  continueLabel?: string | null;
  /** A tela mostra os acontecimentos da fase com sequência maior que esta (o que veio antes é de outro momento). */
  since?: number;
  /** A trilha do dia. */
  steps?: { key: string; label: string }[];
  /** O próximo momento. */
  following?: string | null;
}

export interface DayRecord {
  id: string;
  seasonId: string;
  number: number;
  title: string | null;
  createdAt: string;
}

export interface DayPhaseRecord {
  id: string;
  dayId: string;
  phase: GamePhase;
  notes: string | null;
  startedAt: string;
  endedAt: string | null;
}

export interface MissionRecord {
  id: string;
  dayId: string;
  name: string;
  description: string | null;
  prizeAvailable: number | null;
  prizeEarned: number;
  /** Quem ganhou escudo, até onde quem está olhando pode saber. */
  rewards: { id: string; missionId: string; playerId: string; rewardType: 'SHIELD'; hidden?: boolean }[];
  /** Escudo misterioso: há escudo, e quem está olhando não sabe de quem nem quantos (a tela mostra um "?"). */
  shieldsHidden?: boolean;
  createdAt: string;
}

export interface Vote {
  id: string;
  round: number;
  voterId: string;
  targetId: string;
}

export interface EndgameVote {
  id: string;
  voterId: string;
  choice: EndgameChoice;
}

/** Um dos Baús do Acaso: o número do baú (a cor, na ordem cinza-azulado, vinho...), quem ficou com ele e se estava vazio. */
export interface RoundTableChest {
  id: string;
  chest: number;
  playerId: string;
  empty: boolean;
}

export interface RoundTableRecord {
  id: string;
  dayId: string;
  kind: RoundTableKind;
  sequence: number;
  banishedPlayerId: string | null;
  /** Poder do Perdão: o mais votado foi perdoado e ninguém saiu (ausente em registros antigos). */
  pardonedPlayerId?: string | null;
  votes: Vote[];
  endgameVotes: EndgameVote[];
  /** O empate persistiu e os Baús do Acaso decidiram (vazio quando a votação decidiu; ausente em registros antigos). */
  chests?: RoundTableChest[];
  notes: string | null;
  revealedRole: PlayerRole | null;
  /** Saiu sem revelar o papel: continua marcado depois do fim, quando o papel já aparece (ausente em registros antigos). */
  roleKeptSecret?: boolean;
  createdAt: string;
}

export interface TraitorMeetingRecord {
  id: string;
  dayId: string;
  murder: { id: string; targetId: string; outcome: MurderOutcome } | null;
  recruitments: { id: string; targetId: string; isUltimatum: boolean; outcome: RecruitmentOutcome }[];
  notes: string | null;
  createdAt: string;
}

export interface DayHistory {
  day: DayRecord;
  phases: DayPhaseRecord[];
  missions: MissionRecord[];
  roundTables: RoundTableRecord[];
  traitorsMeeting: TraitorMeetingRecord | null;
  /** Narrativa da simulação automática. */
  events: SimulationEventRecord[];
}

export interface SimulationEventRecord {
  id: string;
  seasonId: string;
  dayId: string;
  phase: GamePhase;
  sequence: number;
  kind: SimulationEventKind;
  tone: PhraseTone | null;
  /** Marcadores {user}, {user1}... na ordem de playerIds. */
  text: string;
  playerIds: string[];
  /** Conversa particular (só quem estava nela viu). */
  isPrivate?: boolean;
  createdAt: string;
}

export interface PrizeTransaction {
  id: string;
  seasonId: string;
  dayId: string | null;
  missionId: string | null;
  type: PrizeTransactionType;
  amount: number;
  description: string | null;
  createdAt: string;
}

export interface SeasonHistory {
  season: Season;
  prizePot: number;
  players: Player[];
  prizeTransactions: PrizeTransaction[];
  winners: Winner[];
  days: DayHistory[];
}

export interface Phrase {
  id: string;
  phase: PhrasePhase;
  tone: PhraseTone;
  behaviorId: string | null;
  text: string;
  createdAt: string;
}

/** O que `fromId` sente por `toId` (0 a 100). */
export interface Relationship {
  fromId: string;
  toId: string;
  trust: number;
  liking: number;
  hatred: number;
  allied: boolean;
}

/** Como o castelo enxerga um jogador (médias do que os outros sentem). */
export interface Standing {
  playerId: string;
  trust: number;
  suspicion: number;
  liking: number;
  hatred: number;
  /** 0 a 1 */
  banishChance: number;
  /** 0 a 1; null para traidores ou sem traidores */
  murderChance: number | null;
  allies: string[];
}

/** Um acontecimento ou reviravolta, como aparece no guia das temporadas. */
export interface GameEvent {
  name: string;
  description: string;
}

export interface EditionMission {
  /** Id no catálogo ("US_S3/cages"): é o que o roteiro de uma temporada guarda. */
  id: string;
  key: string;
  origin: string;
  name: string;
  description: string;
  /** Valor máximo, na moeda da versão (dólar nos EUA, libra no Reino Unido). */
  prizeAvailable: number;
  /** O que ela pode deixar para a noite, além do dinheiro. */
  effects: MissionEffect[];
  kind: 'REGULAR' | 'SEER' | 'FINALE';
}

/** Uma temporada do programa: missões na ordem da exibição e reviravoltas próprias. */
export interface Edition {
  pool: MissionPool;
  country: 'US' | 'UK' | 'MIX';
  season: number | null;
  label: string;
  summary: string;
  currency: 'USD' | 'GBP';
  twists: GameEvent[];
  missions: EditionMission[];
}

export interface EditionsGuide {
  commonEvents: GameEvent[];
  editions: Edition[];
}

export interface CastRankingRow {
  position: number;
  character: Character;
  stats: CharacterStats;
  score: number;
}

export interface Relationships {
  relationships: Relationship[];
  standings: Standing[];
}
