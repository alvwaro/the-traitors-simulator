import { enumOf, MISSION_POOLS, type EnumValue, type MissionPool, type SeasonMode } from './enums';
import { MAX_LATE_ARRIVALS, MAX_ROOM_MOVES } from './rules';

/**
 * O roteiro de uma temporada simulada: as missões (uma a uma, na ordem) e as dinâmicas (poderes, reviravoltas e
 * acontecimentos). Cada missão e cada dinâmica é um item da temporada, com os próprios ajustes: entra, sai ou muda
 * sem mexer nas outras. Quem parte de uma temporada do programa começa com as missões e as dinâmicas dela.
 *
 * Dinâmica nova: os ajustes em DynamicSettings, o registro em DYNAMICS e a regra no motor da simulação.
 * O banco, a API e as telas leem daqui, então não mudam.
 */

// ---------------------------------------------------------------------------------------------
// Missões
// ---------------------------------------------------------------------------------------------

/**
 * O que uma missão pode deixar para a noite, além do dinheiro. SHIELDS: escudos à vista de todos;
 * SECRET_SHIELDS: quem fica com um escudo guarda segredo, e só o público sabe de quem ele é.
 * POISON: a noite vira um jantar em que alguém é envenenado; FIRE_CIRCLE: a mesa redonda vira o Círculo de Fogo.
 */
export const MissionEffect = enumOf('SHIELDS', 'SECRET_SHIELDS', 'TARGETS', 'NO_MURDER', 'POISON', 'FIRE_CIRCLE');
export type MissionEffect = EnumValue<typeof MissionEffect>;

/** A missão dá escudos (à vista de todos ou em segredo)? */
export const givesShields = (effects: readonly MissionEffect[]) => effects.some((e) => e === MissionEffect.SHIELDS || e === MissionEffect.SECRET_SHIELDS);

/**
 * Como os escudos de uma missão aparecem. SEASON: pela regra da temporada (a chance do Escudo Misterioso);
 * EXPOSED: a missão mostra quem ganhou (nas de escudo em segredo, só ao público); SECRET: ninguém sabe quem ganhou (aparece "?").
 */
export const ShieldReveal = enumOf('SEASON', 'EXPOSED', 'SECRET');
export type ShieldReveal = EnumValue<typeof ShieldReveal>;

/** Uma missão no roteiro da temporada. */
export interface PlannedMission {
  /** Id no catálogo: a temporada do programa e a prova ("US_S3/cages"). A mesma prova muda de uma versão para outra. */
  missionId: string;
  shields: ShieldReveal;
}

// ---------------------------------------------------------------------------------------------
// Dinâmicas
// ---------------------------------------------------------------------------------------------

/** Poderes de quem os ganha, reviravoltas do jogo, acontecimentos do castelo e o que só existe no modo Jogador. */
export const DynamicKind = enumOf('POWER', 'TWIST', 'EVENT', 'PLAYER');
export type DynamicKind = EnumValue<typeof DynamicKind>;

type NoSettings = Record<string, never>;

/** Os ajustes de cada dinâmica. */
export interface DynamicSettings {
  SEER: NoSettings;
  PARDON: NoSettings;
  COFFINS: NoSettings;
  TEMPTATION: NoSettings;
  /** chance: em quantas das missões que dão escudo (em %) ninguém sabe quem ganhou. */
  HIDDEN_SHIELDS: { chance: number };
  /** arrivals: quantas pessoas entram depois do começo (sorteadas do banco de personagens da temporada). */
  LATE_ARRIVAL: { arrivals: number };
  /** chance: em quantas das mesas redondas (em %) um embate deixa só dois nomes em jogo. */
  RIVALRY: { chance: number };
  SECRET_BONDS: NoSettings;
  CONFESSION: NoSettings;
  WITHDRAWALS: NoSettings;
  /** moves: trocas de cômodo por momento. hints: da porta, ver quantos estão em cada um e reconhecer uma voz. */
  ROOMS: { moves: number; hints: boolean };
}

export type DynamicKey = keyof DynamicSettings;

/** As dinâmicas de uma temporada: só as ligadas aparecem, cada uma com os seus ajustes. */
export type SeasonDynamics = { [K in DynamicKey]?: DynamicSettings[K] };

/** Um ajuste numérico (um controle deslizante na tela). */
export interface NumberSetting {
  type: 'number';
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  initial: number;
  unit?: '%';
}

/** Um ajuste de ligar e desligar. */
export interface ToggleSetting {
  type: 'toggle';
  label: string;
  hint: string;
  initial: boolean;
}

export type DynamicSetting = NumberSetting | ToggleSetting;

export interface DynamicInfo<K extends DynamicKey = DynamicKey> {
  kind: DynamicKind;
  name: string;
  /** Uma linha, para as listas (a explicação inteira fica em `description`). */
  summary: string;
  description: string;
  /** Temporadas do programa em que ela já vem ligada (nas outras, dá para acrescentar). */
  pools: readonly MissionPool[];
  /** Só existe nestes modos (sem isto, em qualquer temporada simulada). */
  modes?: readonly SeasonMode[];
  settings: { readonly [S in keyof DynamicSettings[K]]: DynamicSettings[K][S] extends number ? NumberSetting : ToggleSetting };
}

/** O registro das dinâmicas, na ordem em que aparecem nas telas. */
export const DYNAMICS: { readonly [K in DynamicKey]: DynamicInfo<K> } = Object.freeze({
  SEER: {
    kind: 'POWER',
    name: 'O Poder do Vidente',
    summary: 'Perto da final, quem ganhar janta a sós com alguém e descobre o papel.',
    description:
      'Perto da final, uma missão de ouro individual dá a quem juntar mais o poder do Vidente: jantar a sós com alguém e descobrir se é Traidor(a) ou Fiel. No café, o Vidente conta a verdade, mente ou guarda segredo.',
    pools: ['US_S3', 'UK_S3', 'MIX'],
    settings: {},
  },
  PARDON: {
    kind: 'POWER',
    name: 'O Poder do Perdão',
    summary: 'No meio do jogo, alguém ganha o poder de perdoar o(a) mais votado(a) da mesa.',
    description:
      'Inspirado em The Traitors: New Blood (EUA). Uma vez por temporada, no meio do jogo, a missão dos espantalhos: quem guardar mais ouro pode perdoar o(a) mais votado(a) da mesa redonda daquele dia. Perdoado(a), ninguém sai e o papel segue em segredo.',
    pools: MISSION_POOLS,
    settings: {},
  },
  COFFINS: {
    kind: 'TWIST',
    name: 'A Noite dos Caixões',
    summary: 'Os Traidores escolhem três nomes; de manhã, um dos caixões está pregado.',
    description:
      'Uma vez por temporada, com o castelo ainda cheio, os Traidores escrevem três nomes para os caixões. Os três passam a noite ali e, de manhã, um deles tem o caixão pregado. Escudo não protege.',
    pools: ['US_S3', 'MIX'],
    settings: {},
  },
  TEMPTATION: {
    kind: 'TWIST',
    name: 'A Tentação',
    summary: 'Um escudo só para si, em troca de um quarto do dinheiro do grupo.',
    description: 'Uma vez por temporada, no fim de uma missão, alguém recebe a oferta de um escudo só seu em troca de um quarto do dinheiro do grupo.',
    pools: MISSION_POOLS,
    settings: {},
  },
  HIDDEN_SHIELDS: {
    kind: 'TWIST',
    name: 'Escudo Misterioso',
    summary: 'Em algumas missões, ninguém fica sabendo quem ganhou escudo.',
    description: 'Em algumas missões, ninguém fica sabendo quem ganhou escudo: a simulação mostra só “?”. Vale para as missões que seguem a regra da temporada.',
    pools: [],
    settings: {
      chance: { type: 'number', label: 'Chance em cada missão', hint: 'Sorteada em cada missão que dá escudo. Em 100%, o escudo é sempre segredo.', min: 5, max: 100, step: 5, initial: 25, unit: '%' },
    },
  },
  LATE_ARRIVAL: {
    kind: 'TWIST',
    name: 'Convidado Surpresa',
    summary: 'No meio do jogo, alguém novo entra no castelo.',
    description:
      'Como na 2ª temporada americana: no meio do jogo, as portas se abrem no começo de uma mesa redonda e entra alguém novo, Fiel, que já vota naquela noite. Quem entra é sorteado do banco de personagens da temporada; com o banco vazio, ninguém entra.',
    pools: ['US_S2'],
    settings: {
      arrivals: { type: 'number', label: 'Quantas pessoas entram', hint: 'Uma por vez, em dias diferentes. O banco de personagens fica logo abaixo do elenco.', min: 1, max: MAX_LATE_ARRIVALS, step: 1, initial: 1 },
    },
  },
  RIVALRY: {
    kind: 'EVENT',
    name: 'Rivalidade Mortal',
    summary: 'Em algumas mesas, um embate deixa só dois nomes na mira dos votos.',
    description:
      'Em algumas mesas redondas, um embate toma conta da sala e os votos ficam entre dois nomes, ditos em voz alta. Quem vota em quem, ninguém conta. No modo Jogador, você ainda pode mudar a noite antes do voto: trocar um dos nomes, defender alguém, virar a mesa ou declarar o seu voto.',
    pools: MISSION_POOLS,
    settings: {
      chance: { type: 'number', label: 'Chance em cada mesa redonda', hint: 'Sorteada a cada mesa. A última mesa do jogo e o Círculo de Fogo ficam de fora.', min: 5, max: 100, step: 5, initial: 50, unit: '%' },
    },
  },
  SECRET_BONDS: {
    kind: 'EVENT',
    name: 'Segredos Revelados',
    summary: 'O castelo pode descobrir, no café, uma dupla que já se conhecia.',
    description: 'Duplas muito próximas podem ser descobertas no café: já se conheciam antes do jogo. O castelo passa a desconfiar dos dois.',
    pools: MISSION_POOLS,
    settings: {},
  },
  CONFESSION: {
    kind: 'EVENT',
    name: 'A Confissão',
    summary: 'Na reta final, um(a) Traidor(a) pode não aguentar mais mentir.',
    description: 'Na reta final, um(a) Traidor(a) que se apegou demais aos Fiéis pode não aguentar mais mentir e confessar diante do Fogo da Verdade.',
    pools: MISSION_POOLS,
    settings: {},
  },
  WITHDRAWALS: {
    kind: 'EVENT',
    name: 'Desistências',
    summary: 'Raramente, alguém vai embora por motivos pessoais.',
    description: 'Raramente (um pouco mais com a loucura alta), alguém deixa o castelo por motivos pessoais. Só com o castelo ainda cheio e, no modo Jogador, nunca é você.',
    pools: MISSION_POOLS,
    settings: {},
  },
  ROOMS: {
    kind: 'PLAYER',
    name: 'Cômodos do Castelo',
    summary: 'Você escolhe em que cômodo entrar e só fala com quem estiver lá.',
    description: 'Antes de conversar, você escolhe aonde ir (salão do café, biblioteca, sala secreta, cozinha, jardins...) e só fala com quem estiver lá.',
    pools: [],
    modes: ['PLAYER'],
    settings: {
      moves: { type: 'number', label: 'Trocas de cômodo por momento', hint: 'Entrar no primeiro cômodo de cada momento não conta.', min: 0, max: MAX_ROOM_MOVES, step: 1, initial: 1 },
      hints: { type: 'toggle', label: 'Dicas da porta', hint: 'Antes de entrar, dá para saber quantos estão em cada cômodo e reconhecer uma voz.', initial: true },
    },
  },
});

export const DYNAMIC_KEYS = Object.freeze(Object.keys(DYNAMICS)) as readonly DynamicKey[];

/** Os ajustes que uma dinâmica tem, para percorrer sem saber qual é ela. */
export function settingsOf(key: DynamicKey): [name: string, setting: DynamicSetting][] {
  return Object.entries(DYNAMICS[key].settings as Record<string, DynamicSetting>);
}

/** Dinâmicas como chegam de fora (a API, o banco): os ajustes podem faltar. */
export type DynamicsInput = { readonly [K in DynamicKey]?: Partial<DynamicSettings[K]> };

function settingProblem(setting: DynamicSetting, value: unknown): string | null {
  if (setting.type === 'toggle') return typeof value === 'boolean' ? null : 'é ligado ou desligado';
  const valid = Number.isInteger(value) && (value as number) >= setting.min && (value as number) <= setting.max;
  return valid ? null : `vai de ${setting.min} a ${setting.max}${setting.unit ?? ''}`;
}

/** O que está errado nas dinâmicas pedidas (null = podem ser gravadas). */
export function dynamicsProblem(dynamics: DynamicsInput): string | null {
  for (const [key, chosen] of Object.entries(dynamics)) {
    if (!(DYNAMIC_KEYS as readonly string[]).includes(key)) return `Dinâmica desconhecida: ${key}`;
    const { name } = DYNAMICS[key as DynamicKey];
    const settings = new Map(settingsOf(key as DynamicKey));
    for (const [id, value] of Object.entries(chosen ?? {})) {
      const setting = settings.get(id);
      if (!setting) return `${name}: ajuste desconhecido (${id})`;
      const problem = settingProblem(setting, value);
      if (problem) return `${name}: ${setting.label.toLowerCase()} ${problem}`;
    }
  }
  return null;
}

/**
 * As dinâmicas com todos os ajustes, na ordem do registro. O que faltar (ou não valer mais) fica no valor inicial:
 * uma temporada gravada antes de um ajuste existir continua funcionando.
 */
export function completeDynamics(dynamics: DynamicsInput): SeasonDynamics {
  const entries = DYNAMIC_KEYS.filter((key) => dynamics[key]).map((key) => {
    const chosen = dynamics[key] as Record<string, unknown>;
    return [key, Object.fromEntries(settingsOf(key).map(([id, setting]) => [id, settingProblem(setting, chosen[id]) ? setting.initial : chosen[id]]))];
  });
  return Object.fromEntries(entries) as SeasonDynamics;
}

/** Só estas dinâmicas, com os ajustes no valor inicial. */
export function newDynamics(keys: readonly DynamicKey[]): SeasonDynamics {
  return completeDynamics(Object.fromEntries(keys.map((key) => [key, {}])));
}

/** As dinâmicas que uma temporada do programa traz. */
export function dynamicsFrom(pool: MissionPool): SeasonDynamics {
  return newDynamics(DYNAMIC_KEYS.filter((key) => DYNAMICS[key].pools.includes(pool)));
}

/** A dinâmica existe neste modo de temporada? (Os cômodos, só no modo Jogador.) */
export function dynamicInMode(key: DynamicKey, mode: SeasonMode): boolean {
  return DYNAMICS[key].modes?.includes(mode) ?? true;
}

/** As dinâmicas que valem neste modo. */
export function dynamicsInMode(dynamics: SeasonDynamics, mode: SeasonMode): SeasonDynamics {
  return Object.fromEntries(Object.entries(dynamics).filter(([key]) => dynamicInMode(key as DynamicKey, mode)));
}

// ---------------------------------------------------------------------------------------------
// Roteiro
// ---------------------------------------------------------------------------------------------

export interface SeasonPlan {
  /** As missões, na ordem em que acontecem. Null: as da temporada do programa escolhida como base. */
  missions: PlannedMission[] | null;
  /** A ordem das missões é sorteada (uma vez: não muda durante a temporada). */
  shuffled: boolean;
  /** A missão do último dia. Null: a da temporada do programa escolhida como base. */
  finaleId: string | null;
  dynamics: SeasonDynamics;
}

/** O roteiro de uma temporada do programa: as missões dela, na ordem em que foram ao ar, e as dinâmicas que ela teve. */
export function planFrom(pool: MissionPool): SeasonPlan {
  return { missions: null, shuffled: pool === 'MIX', finaleId: null, dynamics: dynamicsFrom(pool) };
}

/**
 * Troca a temporada do programa que serve de base: as missões e a final passam a ser as da nova. Nas dinâmicas,
 * entram e saem só as que uma tem e a outra não; o que foi acrescentado, tirado ou ajustado à mão continua.
 * Com a mesma base, o roteiro fica como está.
 */
export function rebasePlan(plan: SeasonPlan, from: MissionPool, to: MissionPool): SeasonPlan {
  if (from === to) return plan;
  const [before, after] = [dynamicsFrom(from), dynamicsFrom(to)];
  const kept = DYNAMIC_KEYS.map((key) => [key, !before[key] === !after[key] ? plan.dynamics[key] : after[key]]);
  return { ...planFrom(to), dynamics: completeDynamics(Object.fromEntries(kept.filter(([, settings]) => settings))) };
}

/** Os dois roteiros são iguais? (A ordem das chaves não importa; a das missões, sim.) */
export function samePlan(a: SeasonPlan, b: SeasonPlan): boolean {
  const written = ({ missions, shuffled, finaleId, dynamics }: SeasonPlan) =>
    JSON.stringify([missions?.map((m) => [m.missionId, m.shields]) ?? null, shuffled, finaleId, completeDynamics(dynamics)]);
  return written(a) === written(b);
}
