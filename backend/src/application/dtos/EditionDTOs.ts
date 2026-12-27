import { MissionPool } from '../../domain/entities';
import { MissionEffect } from '../../domain/enums';

export interface GameEventOutput {
  name: string;
  description: string;
}

export interface EditionMissionOutput {
  /** Id no catálogo ("US_S3/cages"): é o que o roteiro de uma temporada guarda. */
  id: string;
  key: string;
  origin: string;
  name: string;
  description: string;
  /** Valor máximo, na moeda da versão (dólar nos EUA, libra no Reino Unido). */
  prizeAvailable: number;
  /** O que ela pode deixar para a noite: escudos, alvos limitados, torre fechada, veneno. */
  effects: MissionEffect[];
  /** Missão comum, a do Vidente ou a do último dia. */
  kind: 'REGULAR' | 'SEER' | 'FINALE';
}

export interface EditionOutput {
  pool: MissionPool;
  country: 'US' | 'UK' | 'MIX';
  season: number | null;
  label: string;
  summary: string;
  currency: 'USD' | 'GBP';
  twists: GameEventOutput[];
  missions: EditionMissionOutput[];
}

export interface EditionsOutput {
  /** Acontecimentos de qualquer temporada simulada. */
  commonEvents: GameEventOutput[];
  editions: EditionOutput[];
}
