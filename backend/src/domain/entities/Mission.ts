import { randomUUID } from 'node:crypto';
import { RewardType } from '../enums';
import { DomainError } from '../errors/DomainError';
import { requiredText } from './values';

export interface MissionRewardProps {
  id: string;
  missionId: string;
  playerId: string;
  rewardType: RewardType;
  /** Escudo escondido. Temporada manual: aparece como "?". Simulação: o dono guardou segredo, e o castelo não sabe. */
  hidden: boolean;
}

export interface MissionProps {
  id: string;
  dayId: string;
  name: string;
  description: string | null;
  prizeAvailable: number | null;
  rewards: MissionRewardProps[];
  /** Escudo misterioso: quem ganhou escudo fica em segredo para quem assiste. */
  shieldsHidden: boolean;
  createdAt: Date;
}

/** Desafio do dia. O valor ganho fica em PrizeTransaction (tipo MISSION). */
export class Mission {
  constructor(private readonly props: MissionProps) {}

  static create(input: { dayId: string; name: string; description?: string | null; prizeAvailable?: number | null; shieldsHidden?: boolean }): Mission {
    const name = requiredText(input.name, 'O nome da missão é obrigatório');
    return new Mission({
      id: randomUUID(),
      dayId: input.dayId,
      name,
      description: input.description ?? null,
      prizeAvailable: input.prizeAvailable ?? null,
      rewards: [],
      shieldsHidden: input.shieldsHidden ?? false,
      createdAt: new Date(),
    });
  }

  get id(): string { return this.props.id; }
  get dayId(): string { return this.props.dayId; }
  get name(): string { return this.props.name; }
  get prizeAvailable(): number | null { return this.props.prizeAvailable; }
  get rewards(): readonly MissionRewardProps[] { return this.props.rewards; }

  grantShield(playerId: string, hidden = false): void {
    const already = this.props.rewards.some((r) => r.playerId === playerId && r.rewardType === RewardType.SHIELD);
    if (already) throw new DomainError('Jogador já recebeu escudo nesta missão');
    this.props.rewards.push({ id: randomUUID(), missionId: this.id, playerId, rewardType: RewardType.SHIELD, hidden });
  }

  shieldedPlayerIds(): string[] {
    return this.props.rewards.filter((r) => r.rewardType === RewardType.SHIELD).map((r) => r.playerId);
  }

  toJSON(): MissionProps { return { ...this.props, rewards: [...this.props.rewards] }; }
}
