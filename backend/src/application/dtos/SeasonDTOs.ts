import { MissionPool, PlanChanges, PlayerProps, PrizeTransactionProps, SeasonProps } from '../../domain/entities';
import { HumanRole, PrizeTransactionType, SeasonMode } from '../../domain/enums';

export interface CreateSeasonInput {
  name: string;
  /** Dono (quem está logado); vem da sessão, nunca do corpo da requisição. */
  ownerId: string;
  mode?: SeasonMode;
  /** Loucura, de 0 a 100. */
  chaos?: number;
  /** A temporada do programa que serve de base ao roteiro. */
  missionPool?: MissionPool;
  /** As missões e as dinâmicas; o que faltar vem da temporada do programa. */
  plan?: PlanChanges;
  /** Modo Jogador: conversas por momento. */
  interactionLimit?: number;
  /** Modo Jogador: o papel do usuário (padrão: sorteado). */
  humanRole?: HumanRole;
  /** Modo Jogador: revelar os acontecimentos um de cada vez. */
  drama?: boolean;
  /** Mostrar as falas da biblioteca de frases (desligado: foco nas eliminações). */
  showPhrases?: boolean;
  /** Modo Jogador: o participante que o usuário controla. */
  human?: { name: string; imageUrl?: string | null } | null;
  currency?: string;
  initialPrizePot?: number;
  maxPrizePot?: number | null;
  /** Preenche o elenco com os personagens de um cast salvo. */
  castId?: string | null;
  /** Personagens salvos avulsos (somados ao cast, se houver). */
  characterIds?: string[];
  /** Personagens salvos que podem entrar no meio do jogo (Convidado Surpresa). */
  reserveIds?: string[];
  /** Quem apresenta, da biblioteca (sem isto, a temporada fica sem apresentador). */
  hostId?: string | null;
}

export interface UpdateSeasonInput {
  seasonId: string;
  name?: string;
  mode?: SeasonMode;
  chaos?: number;
  /** Trocar de base troca as missões e as dinâmicas que vieram dela (as escolhidas à mão continuam). */
  missionPool?: MissionPool;
  /** Só as partes do roteiro que mudam. */
  plan?: PlanChanges;
  interactionLimit?: number;
  humanRole?: HumanRole;
  drama?: boolean;
  showPhrases?: boolean;
  /** O banco de personagens: vem da biblioteca de quem está logado. */
  reserveIds?: string[];
  /** Quem apresenta (null: ninguém). Sem o campo, fica como está. */
  hostId?: string | null;
  currency?: string;
  initialPrizePot?: number;
  maxPrizePot?: number | null;
}

export interface SeasonIdInput {
  seasonId: string;
}

export interface SeasonDetailsOutput extends SeasonProps {
  prizePot: number;
  players: PlayerProps[];
}

export interface SaveSeasonAsCastInput {
  seasonId: string;
  /** Dono (quem está logado); vem da sessão, nunca do corpo da requisição. */
  ownerId: string;
  name: string;
  description?: string | null;
}

export interface PrizeAdjustmentInput {
  seasonId: string;
  type: typeof PrizeTransactionType.PENALTY | typeof PrizeTransactionType.ADJUSTMENT;
  /** PENALTY: valor positivo que será descontado. ADJUSTMENT: positivo ou negativo. */
  amount: number;
  description?: string | null;
}

export interface PrizeAdjustmentOutput {
  transaction: PrizeTransactionProps;
  prizePot: number;
}
