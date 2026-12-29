import type { HumanRole, SeasonMode } from '../../domain/enums';
import type { Cast, MissionPool, PrizeTransaction, Season, SeasonDetails, SeasonPlan } from '../../domain/models';
import type { IHttpClient } from '../http/HttpClient';

export interface PrizeSettings {
  currency?: string;
  initialPrizePot?: number;
  maxPrizePot?: number | null;
}

export interface SimulationSettings {
  chaos?: number;
  /** A temporada do programa que serve de base para o roteiro. */
  missionPool?: MissionPool;
  /** O roteiro: cada parte enviada troca a de antes por inteiro; as que faltam ficam como estão. */
  plan?: Partial<SeasonPlan>;
  interactionLimit?: number;
  /** Modo Jogador: ser Fiel, ser Traidor(a) ou deixar para o sorteio. */
  humanRole?: HumanRole;
  /** Modo Jogador: revelar os acontecimentos um de cada vez. */
  drama?: boolean;
  /** Mostrar as falas da biblioteca de frases. */
  showPhrases?: boolean;
  /** O banco de personagens (Convidado Surpresa). */
  reserveIds?: string[];
  /** Quem apresenta (null: ninguém; sem o campo, fica como está). */
  hostId?: string | null;
}

export interface CreateSeasonInput extends PrizeSettings, SimulationSettings {
  name: string;
  mode?: SeasonMode;
  /** Modo Jogador: quem é você no castelo. */
  human?: { name: string; imageUrl?: string | null } | null;
  castId?: string | null;
  characterIds?: string[];
}

export type SeasonUpdate = PrizeSettings & SimulationSettings & { name?: string; mode?: SeasonMode };

export interface PrizeAdjustmentInput {
  type: 'PENALTY' | 'ADJUSTMENT';
  amount: number;
  description?: string | null;
}

export interface ISeasonService {
  list(): Promise<Season[]>;
  get(id: string): Promise<SeasonDetails>;
  create(input: CreateSeasonInput): Promise<SeasonDetails>;
  update(id: string, input: SeasonUpdate): Promise<Season>;
  remove(id: string): Promise<void>;
  saveAsCast(id: string, input: { name: string; description?: string | null }): Promise<Cast>;
  adjustPrize(id: string, input: PrizeAdjustmentInput): Promise<{ transaction: PrizeTransaction; prizePot: number }>;
}

export class SeasonService implements ISeasonService {
  constructor(private readonly http: IHttpClient) {}

  list() {
    return this.http.get<Season[]>('/seasons');
  }

  get(id: string) {
    return this.http.get<SeasonDetails>(`/seasons/${id}`);
  }

  create(input: CreateSeasonInput) {
    return this.http.post<SeasonDetails>('/seasons', input);
  }

  update(id: string, input: SeasonUpdate) {
    return this.http.patch<Season>(`/seasons/${id}`, input);
  }

  remove(id: string) {
    return this.http.delete(`/seasons/${id}`);
  }

  saveAsCast(id: string, input: { name: string; description?: string | null }) {
    return this.http.post<Cast>(`/seasons/${id}/save-as-cast`, input);
  }

  adjustPrize(id: string, input: PrizeAdjustmentInput) {
    return this.http.post<{ transaction: PrizeTransaction; prizePot: number }>(`/seasons/${id}/prize-adjustments`, input);
  }
}
