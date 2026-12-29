import { randomUUID } from 'node:crypto';
import { dynamicsInMode, MISSION_POOLS, MissionPool, planFrom, rebasePlan, samePlan, SeasonDynamics, SeasonPlan } from '@traitors/shared';
import { GamePhase, HumanRole, SeasonMode, SeasonStatus } from '../enums';
import { DomainError } from '../errors/DomainError';
import { SeasonHost } from './Host';
import { changePlan, PlanChanges } from './SeasonPlan';
import { MAX_RESERVES } from '../rules';
import { requiredText, uniqueIds } from './values';

/** A temporada do programa (país + número) que serve de base ao roteiro (MIX = todas, embaralhadas). */
export { MISSION_POOLS } from '@traitors/shared';
export type { MissionPool } from '@traitors/shared';

/** Temporadas criadas antes da separação EUA/Reino Unido guardavam só o número (S1, S2, S3). */
export function normalizeMissionPool(value: string): MissionPool {
  if (value === 'S1' || value === 'S2' || value === 'S3') return `US_${value}`;
  return (MISSION_POOLS as readonly string[]).includes(value) ? (value as MissionPool) : 'US_S3';
}

export interface SimulationSettings {
  /** Loucura, de 0 a 100: chance de cada decisão fugir do comportamento esperado. */
  chaos?: number;
  /** A temporada do programa que serve de base: trocar de base leva o roteiro junto (ver rebasePlan). */
  missionPool?: MissionPool;
  /** As missões e as dinâmicas (só o que muda). */
  plan?: PlanChanges;
  /** Modo Jogador: quantas conversas o usuário pode ter em cada momento. */
  interactionLimit?: number;
  /** Modo Jogador: o papel do usuário na escolha dos Traidores. */
  humanRole?: HumanRole;
}

/** Como a simulação é mostrada: pode mudar a qualquer momento (não muda o jogo). */
export interface DisplaySettings {
  /** Modo Jogador: os acontecimentos de cada momento aparecem um de cada vez. */
  drama?: boolean;
  /** Falas da biblioteca de frases na narrativa (desligado: só as que envolvem o jogador). */
  showPhrases?: boolean;
}

export interface SeasonProps {
  id: string;
  name: string;
  castId: string | null;
  mode: SeasonMode;
  chaos: number;
  missionPool: MissionPool;
  /** O roteiro: as missões, uma a uma, e as dinâmicas (poderes, reviravoltas e acontecimentos). */
  plan: SeasonPlan;
  interactionLimit: number;
  /** Modo Jogador: Fiel, Traidor(a) ou o que o sorteio decidir. */
  humanRole: HumanRole;
  /** Modo Jogador: revelar os acontecimentos um de cada vez. */
  drama: boolean;
  /** Mostrar as falas da biblioteca de frases. */
  showPhrases: boolean;
  /** Quem apresenta a temporada (null: a narrativa segue sem apresentador). */
  host: SeasonHost | null;
  /** O banco de personagens (da biblioteca): de onde sai quem entra no meio do jogo (dinâmica Convidado Surpresa). */
  reserveIds: string[];
  /** Memória da simulação automática entre fases (reviravoltas já usadas etc.). */
  simState: Record<string, unknown>;
  status: SeasonStatus;
  currentDay: number | null;
  currentPhase: GamePhase | null;
  currency: string;
  initialPrizePot: number;
  maxPrizePot: number | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  /** Quem criou a temporada (Minha Área). Null só em registros anteriores às contas. */
  ownerId: string | null;
}

export interface PrizeSettings {
  currency?: string;
  initialPrizePot?: number;
  maxPrizePot?: number | null;
}

/** Aggregate root: guarda o "ponteiro" de onde a simulação está (dia + fase). */
export class Season {
  constructor(private readonly props: SeasonProps) {}

  static create(input: { name: string; ownerId: string; castId?: string | null; mode?: SeasonMode; reserveIds?: readonly string[]; host?: SeasonHost | null } & PrizeSettings & SimulationSettings & DisplaySettings): Season {
    const season = new Season({
      id: randomUUID(),
      name: '',
      castId: input.castId ?? null,
      mode: input.mode ?? SeasonMode.MANUAL,
      chaos: 0,
      missionPool: 'US_S3',
      plan: planFrom('US_S3'),
      interactionLimit: 3,
      humanRole: HumanRole.RANDOM,
      drama: false,
      showPhrases: true,
      host: input.host ?? null,
      reserveIds: [],
      simState: {},
      status: SeasonStatus.SETUP,
      currentDay: null,
      currentPhase: null,
      currency: 'BRL',
      initialPrizePot: 0,
      maxPrizePot: null,
      createdAt: new Date(),
      startedAt: null,
      finishedAt: null,
      ownerId: input.ownerId,
    });
    season.rename(input.name);
    season.configurePrize(input);
    season.configureSimulation(input);
    season.configureDisplay(input);
    if (input.reserveIds) season.configureReserves(input.reserveIds);
    return season;
  }

  get id(): string { return this.props.id; }
  get name(): string { return this.props.name; }
  get castId(): string | null { return this.props.castId; }
  get ownerId(): string | null { return this.props.ownerId; }
  get mode(): SeasonMode { return this.props.mode; }
  get chaos(): number { return this.props.chaos; }
  get missionPool(): MissionPool { return this.props.missionPool; }
  get plan(): SeasonPlan { return this.props.plan; }
  /** As dinâmicas que valem nesta temporada, cada uma com os seus ajustes (as desligadas não aparecem). */
  get dynamics(): SeasonDynamics { return dynamicsInMode(this.props.plan.dynamics, this.props.mode); }
  get interactionLimit(): number { return this.props.interactionLimit; }
  get humanRole(): HumanRole { return this.props.humanRole; }
  get showPhrases(): boolean { return this.props.showPhrases; }
  get host(): SeasonHost | null { return this.props.host; }
  get reserveIds(): readonly string[] { return this.props.reserveIds; }
  get simState(): Record<string, unknown> { return this.props.simState; }
  get status(): SeasonStatus { return this.props.status; }
  get currentDay(): number | null { return this.props.currentDay; }
  get currentPhase(): GamePhase | null { return this.props.currentPhase; }
  get currency(): string { return this.props.currency; }
  get initialPrizePot(): number { return this.props.initialPrizePot; }
  get maxPrizePot(): number | null { return this.props.maxPrizePot; }

  /** A simulação decide as fases (automática ou com o usuário jogando). */
  isAutomatic(): boolean { return this.props.mode !== SeasonMode.MANUAL; }
  isPlayerMode(): boolean { return this.props.mode === SeasonMode.PLAYER; }
  isInSetup(): boolean { return this.props.status === SeasonStatus.SETUP; }
  isEndgame(): boolean { return this.props.status === SeasonStatus.ENDGAME; }
  isFinished(): boolean { return this.props.status === SeasonStatus.FINISHED; }
  isInProgress(): boolean {
    return this.props.status === SeasonStatus.IN_PROGRESS || this.props.status === SeasonStatus.ENDGAME;
  }

  rename(name: string): void {
    this.props.name = requiredText(name, 'O nome da temporada é obrigatório');
  }

  /** O modo (manual ou automático) só pode mudar antes do início. */
  changeMode(mode: SeasonMode): void {
    if (mode === this.props.mode) return;
    if (!this.isInSetup()) throw new DomainError('O modo da temporada só pode mudar antes do início');
    this.props.mode = mode;
  }

  /** Loucura, conversas, papel, missões e dinâmicas: só antes do início. */
  configureSimulation(settings: SimulationSettings): void {
    const { chaos = this.props.chaos, interactionLimit = this.props.interactionLimit, humanRole = this.props.humanRole, missionPool = this.props.missionPool } = settings;
    if (!MISSION_POOLS.includes(missionPool)) throw new DomainError('Conjunto de missões inválido');
    const plan = changePlan(rebasePlan(this.props.plan, this.props.missionPool, missionPool), settings.plan ?? {});
    const next = { chaos, interactionLimit, humanRole, missionPool };
    const same = Object.entries(next).every(([key, value]) => this.props[key as keyof typeof next] === value) && samePlan(plan, this.props.plan);
    if (same) return;
    if (!this.isInSetup()) throw new DomainError('Loucura, conversas, papel, missões e dinâmicas só podem mudar antes do início');
    if (!Number.isInteger(chaos) || chaos < 0 || chaos > 100) throw new DomainError('A loucura vai de 0% a 100%');
    if (!Number.isInteger(interactionLimit) || interactionLimit < 0 || interactionLimit > 20) {
      throw new DomainError('O limite de conversas vai de 0 a 20 por momento');
    }
    Object.assign(this.props, { ...next, plan });
  }

  /** O banco de personagens que podem entrar no meio do jogo: só antes do início. */
  configureReserves(characterIds: readonly string[]): void {
    const ids = uniqueIds(characterIds);
    if (ids.join() === this.props.reserveIds.join()) return;
    if (!this.isInSetup()) throw new DomainError('O banco de personagens só pode mudar antes do início');
    if (ids.length > MAX_RESERVES) throw new DomainError(`O banco tem no máximo ${MAX_RESERVES} personagens`);
    this.props.reserveIds = ids;
  }

  /** Drama e falas: só mudam o que aparece na tela, então valem a qualquer momento. */
  configureDisplay(settings: DisplaySettings): void {
    if (settings.drama !== undefined) this.props.drama = settings.drama;
    if (settings.showPhrases !== undefined) this.props.showPhrases = settings.showPhrases;
  }

  /** Quem apresenta pode entrar, sair ou mudar no meio da temporada: as próximas falas são de quem estiver aqui. */
  linkHost(host: SeasonHost | null): void {
    this.props.host = host;
  }

  recordSimState(state: Record<string, unknown>): void {
    this.props.simState = { ...state };
  }

  configurePrize(settings: PrizeSettings): void {
    if (!this.isInSetup()) throw new DomainError('O prêmio só pode ser configurado antes do início da temporada');
    const initial = settings.initialPrizePot ?? this.props.initialPrizePot;
    const max = settings.maxPrizePot !== undefined ? settings.maxPrizePot : this.props.maxPrizePot;
    if (initial < 0) throw new DomainError('O prêmio inicial não pode ser negativo');
    if (max !== null && max < initial) throw new DomainError('O prêmio máximo não pode ser menor que o inicial');
    this.props.currency = (settings.currency ?? this.props.currency).toUpperCase();
    this.props.initialPrizePot = initial;
    this.props.maxPrizePot = max;
  }

  start(day: number, phase: GamePhase): void {
    if (!this.isInSetup()) throw new DomainError('A temporada já foi iniciada');
    this.props.status = SeasonStatus.IN_PROGRESS;
    this.props.currentDay = day;
    this.props.currentPhase = phase;
    this.props.startedAt = new Date();
  }

  moveTo(day: number, phase: GamePhase): void {
    if (!this.isInProgress()) throw new DomainError('A temporada não está em andamento');
    this.props.currentDay = day;
    this.props.currentPhase = phase;
  }

  startEndgame(): void {
    if (this.props.status !== SeasonStatus.IN_PROGRESS) {
      throw new DomainError('A final só pode começar com a temporada em andamento');
    }
    this.props.status = SeasonStatus.ENDGAME;
  }

  finish(): void {
    if (!this.isInProgress()) throw new DomainError('A temporada não está em andamento');
    this.props.status = SeasonStatus.FINISHED;
    this.props.currentPhase = GamePhase.FINALE;
    this.props.finishedAt = new Date();
  }

  toJSON(): SeasonProps { return { ...this.props, plan: structuredClone(this.props.plan), reserveIds: [...this.props.reserveIds], simState: { ...this.props.simState } }; }
}
