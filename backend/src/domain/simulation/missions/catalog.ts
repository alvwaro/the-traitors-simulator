import { DYNAMIC_KEYS, DYNAMICS, MISSION_POOLS, MissionPool, SeasonPlan } from '@traitors/shared';
import { ShieldReveal } from '../../enums';
import { seededRng, shuffle } from '../random';
import { MissionDefinition } from './MissionContext';
import { UK_SEASON_1_FINALE, UK_SEASON_1_MISSIONS, US_SEASON_1_FINALE, US_SEASON_1_MISSIONS } from './season1';
import { UK_SEASON_2_FINALE, UK_SEASON_2_MISSIONS, US_SEASON_2_FINALE, US_SEASON_2_MISSIONS } from './season2';
import { UK_SEASON_3_FINALE, UK_SEASON_3_MISSIONS, UK_SEASON_3_SEER, US_SEASON_3_FINALE, US_SEASON_3_MISSIONS, US_SEASON_3_SEER } from './season3';
import { US_SEASON_4_FINALE, US_SEASON_4_MISSIONS } from './season4';
import { PARDON_MISSION_UK, PARDON_MISSION_US } from './newBlood';

/** Uma reviravolta ou acontecimento do jogo, como aparece no guia das temporadas. */
export interface GameEvent {
  name: string;
  description: string;
}

/**
 * Missão no catálogo. A mesma prova muda de valor, de regras e de escudos entre as versões do programa, então o id
 * leva a temporada de onde ela vem: "US_S3/cages" e "UK_S3/cages" são duas missões.
 */
export interface CatalogMission extends MissionDefinition {
  id: string;
}

/**
 * Uma temporada do programa (país + número): as missões na ordem da exibição, a missão final
 * e as reviravoltas que só aconteceram nela. As dinâmicas (Vidente, caixões...) ficam no registro DYNAMICS.
 */
export interface Edition {
  pool: MissionPool;
  country: 'US' | 'UK' | 'MIX';
  season: number | null;
  label: string;
  summary: string;
  missions: readonly CatalogMission[];
  /** Missão do último dia, com a reta final já começada. */
  finale: readonly CatalogMission[];
  twists: readonly GameEvent[];
}

function catalogued(pool: MissionPool, missions: readonly MissionDefinition[]): CatalogMission[] {
  return missions.map((m) => ({ ...m, id: `${pool}/${m.key}` }));
}

const asEvent = ({ name, description }: GameEvent): GameEvent => ({ name, description });

/** As dinâmicas que só algumas temporadas do programa trouxeram (as de todas estão em COMMON_EVENTS). */
function ownDynamics(pool: MissionPool): GameEvent[] {
  return DYNAMIC_KEYS.map((key) => DYNAMICS[key])
    .filter((d) => d.pools.includes(pool) && d.pools.length < MISSION_POOLS.length)
    .map(asEvent);
}

const POISON: GameEvent = {
  name: 'A Taça Envenenada',
  description:
    'Na noite do cemitério não há torre: há um jantar, e um Traidor precisa fazer alguém aceitar o veneno à vista de todos, entre drinks e sobremesas inocentes. No café, todos descem e descobrem que alguém foi envenenado. ' +
    'No funeral, um quiz tira inocentes da lista e o castelo vota: acertando quem foi, a pessoa se salva; errando, morre ali mesmo.',
};
const FIRE_CIRCLE: GameEvent = {
  name: 'O Círculo de Fogo',
  description:
    'No dia das duplas na floresta não há mesa redonda. Quem ganhou os escudos salva alguém, que salva o próximo, e assim por diante até restarem cinco no escuro: ninguém é banido, e só esses podem ser assassinados naquela noite.',
};
const LONGBOAT: GameEvent = {
  name: 'Os Acorrentados do Lago',
  description: 'Na missão do barco viking, quem fica acorrentado nos pontões é o único que pode ser assassinado naquela noite. Quanto menos pontões o barco visita, menos gente divide o risco, e quem ficou para trás guarda rancor.',
};
const DUNGEON: GameEvent = {
  name: 'A Masmorra',
  description: 'O grupo condena quatro jogadores à masmorra. A equipe vencedora da missão liberta um deles, e os Traidores só podem assassinar um dos que sobraram.',
};
const MONUMENT: GameEvent = {
  name: 'O Monumento dos Traidores',
  description: 'Se as charadas abrirem o monumento, a torre fica fechada: não há assassinato naquela noite.',
};
const STATUE: GameEvent = {
  name: 'A Estátua dos Traidores',
  description: 'Na missão da pólvora britânica, 500 kg de pólvora explodem a estátua dos Traidores e impedem o assassinato daquela noite.',
};
const GRAVES: GameEvent = {
  name: 'A Lista da Morte',
  description: 'Na 4ª temporada americana, várias missões decidem quem pode morrer: os caixões enterrados nas covas, os que ficam presos nas jaulas do pântano e os quatro nomes que os Traidores dão na última pergunta das caixas. Naquela noite, só eles podem ser assassinados.',
};
const FOUNTAIN_PACT: GameEvent = {
  name: 'O Pacto da Fonte',
  description: 'Escudos escondidos debaixo das estátuas da fonte: se ninguém pegar nenhum, não há assassinato naquela noite. Basta um escudo pego em segredo para a torre abrir.',
};
const ARMOURY: GameEvent = {
  name: 'O Arsenal',
  description: 'Em várias missões, a equipe mais rápida entra no arsenal, onde um escudo espera por alguém.',
};

const US_S1: Edition = {
  pool: 'US_S1',
  country: 'US',
  season: 1,
  label: 'EUA · 1ª temporada (2023)',
  summary: 'A primeira versão americana, com valores em dólar. Poucos escudos (quase todos no arsenal) e o Lago Glass como missão final.',
  missions: catalogued('US_S1', US_SEASON_1_MISSIONS),
  finale: catalogued('US_S1', [US_SEASON_1_FINALE]),
  twists: [],
};

const UK_S1: Edition = {
  pool: 'UK_S1',
  country: 'UK',
  season: 1,
  label: 'Reino Unido · 1ª temporada (2022)',
  summary: 'A temporada original, com valores em libra. As ovelhas, a estrada da verdade e a ponte vendada só existiram aqui; o arsenal distribui escudos em várias missões.',
  missions: catalogued('UK_S1', UK_SEASON_1_MISSIONS),
  finale: catalogued('UK_S1', [UK_SEASON_1_FINALE]),
  twists: [ARMOURY],
};

const US_S2: Edition = {
  pool: 'US_S2',
  country: 'US',
  season: 2,
  label: 'EUA · 2ª temporada (2024)',
  summary: 'Valores em dólar e escudos escondidos em quase toda missão. Tem o jantar do veneno seguido do funeral, o Círculo de Fogo no lugar de uma mesa redonda, e todas as missões pedem alguma escolha sua no modo Jogador.',
  missions: catalogued('US_S2', US_SEASON_2_MISSIONS),
  finale: catalogued('US_S2', [US_SEASON_2_FINALE]),
  twists: [POISON, FIRE_CIRCLE],
};

const UK_S2: Edition = {
  pool: 'UK_S2',
  country: 'UK',
  season: 2,
  label: 'Reino Unido · 2ª temporada (2024)',
  summary: 'Valores em libra. Além da taça envenenada, a masmorra limita o assassinato a quatro condenados e o monumento fecha a torre por uma noite.',
  missions: catalogued('UK_S2', UK_SEASON_2_MISSIONS),
  finale: catalogued('UK_S2', [UK_SEASON_2_FINALE]),
  twists: [DUNGEON, POISON, MONUMENT],
};

const US_S3: Edition = {
  pool: 'US_S3',
  country: 'US',
  season: 3,
  label: 'EUA · 3ª temporada (2025)',
  summary: 'Valores em dólar. Abre com o barco viking, tem a noite dos caixões e o poder do Vidente antes do Dia do Juízo Final.',
  missions: catalogued('US_S3', US_SEASON_3_MISSIONS),
  finale: catalogued('US_S3', [US_SEASON_3_FINALE]),
  twists: [LONGBOAT, ...ownDynamics('US_S3')],
};

const UK_S3: Edition = {
  pool: 'UK_S3',
  country: 'UK',
  season: 3,
  label: 'Reino Unido · 3ª temporada (2025)',
  summary: 'Valores em libra. Começa no trem, a pólvora pode salvar uma noite, e a cerimônia da verdade e os desaparecidos só existiram aqui. Também tem o Vidente.',
  missions: catalogued('UK_S3', UK_SEASON_3_MISSIONS),
  finale: catalogued('UK_S3', [UK_SEASON_3_FINALE]),
  twists: [STATUE, LONGBOAT, ...ownDynamics('UK_S3')],
};

const US_S4: Edition = {
  pool: 'US_S4',
  country: 'US',
  season: 4,
  label: 'EUA · 4ª temporada (2026)',
  summary:
    'Valores em dólar. Caixões nas covas, jaulas no pântano e a pergunta final das caixas limitam quem pode ser assassinado; na fonte, se ninguém pegar escudo, a torre fica fechada. Termina com o salto do helicóptero.',
  missions: catalogued('US_S4', US_SEASON_4_MISSIONS),
  finale: catalogued('US_S4', [US_SEASON_4_FINALE]),
  twists: [GRAVES, FOUNTAIN_PACT],
};

const REAL: readonly Edition[] = [US_S1, UK_S1, US_S2, UK_S2, US_S3, UK_S3, US_S4];

/** Sem repetir a mesma prova: fica a primeira versão que aparece (a americana, quando as duas existem). */
function distinct(missions: readonly CatalogMission[]): CatalogMission[] {
  const byKey = new Map<string, CatalogMission>();
  for (const m of missions) if (!byKey.has(m.key)) byKey.set(m.key, m);
  return [...byKey.values()];
}

const ALL_MISSIONS = distinct(REAL.flatMap((e) => e.missions));

const MIX: Edition = {
  pool: 'MIX',
  country: 'MIX',
  season: null,
  label: 'Todas, embaralhadas',
  summary: 'As provas de todas as temporadas, dos dois países, numa ordem sorteada (a mesma a cada simulação). Todas as reviravoltas podem acontecer.',
  missions: ALL_MISSIONS,
  finale: distinct(REAL.flatMap((e) => e.finale)),
  twists: [LONGBOAT, ...ownDynamics('MIX'), DUNGEON, POISON, FIRE_CIRCLE, MONUMENT, STATUE, ARMOURY, GRAVES, FOUNTAIN_PACT],
};

export const EDITIONS: readonly Edition[] = [...REAL, MIX];

/** O que acontece em qualquer temporada simulada, seja qual for a escolhida. */
export const COMMON_EVENTS: readonly GameEvent[] = [
  { name: 'A Chegada', description: 'Primeiras impressões, conversas de canto e as primeiras alianças antes de o jogo começar.' },
  { name: 'O Toque no Ombro', description: 'À meia-noite, os Traidores são escolhidos em segredo. Só o público sabe quem são.' },
  { name: 'O Café da Manhã', description: 'Quem entra pela porta sobreviveu à noite; quem não entra foi assassinado(a). Um escudo pode ter salvado alguém.' },
  { name: 'A Missão', description: 'Uma prova por dia para encher o prêmio e, às vezes, ganhar escudos. Cada missão tem imprevistos e relógio: pode render tudo ou nada.' },
  asEvent(DYNAMICS.TEMPTATION),
  { name: 'A Mesa Redonda', description: 'Debate, acusações e votos. O mais votado é banido(a) e revela o papel; empate leva a uma revotação.' },
  asEvent(DYNAMICS.RIVALRY),
  { name: 'A Torre', description: 'Os Traidores escolhem quem assassinar. Com poucos Traidores, podem recrutar um Fiel ou dar um ultimato: juntar-se a eles ou morrer.' },
  asEvent(DYNAMICS.PARDON),
  asEvent(DYNAMICS.SECRET_BONDS),
  asEvent(DYNAMICS.WITHDRAWALS),
  { name: 'A Reta Final', description: 'Com cinco jogadores ou menos, os assassinatos acabam: missão final, última mesa redonda e o Fogo da Verdade (encerrar o jogo ou banir de novo). Os banidos da reta final saem sem revelar o papel.' },
  asEvent(DYNAMICS.CONFESSION),
];

/** Temporadas criadas antes da separação EUA/Reino Unido guardavam só o número. */
const LEGACY: Record<string, MissionPool> = { S1: 'US_S1', S2: 'US_S2', S3: 'US_S3' };

export function editionFor(pool: MissionPool | string): Edition {
  const key = LEGACY[pool] ?? pool;
  return EDITIONS.find((e) => e.pool === key) ?? US_S3;
}

const REGULAR_MISSIONS = new Map(REAL.flatMap((e) => e.missions).map((m) => [m.id, m]));
const FINALE_MISSIONS = new Map(REAL.flatMap((e) => e.finale).map((m) => [m.id, m]));

/** Missão comum do catálogo, pelo id ("US_S3/cages"). */
export function missionById(id: string): CatalogMission | undefined {
  return REGULAR_MISSIONS.get(id);
}

/** Missão do último dia, pelo id ("US_S3/helicopter"). */
export function finaleById(id: string): CatalogMission | undefined {
  return FINALE_MISSIONS.get(id);
}

/** De onde saem as missões de uma temporada: a temporada do programa que serve de base, o roteiro e o id (a semente dos sorteios). */
export interface MissionSource {
  id: string;
  missionPool: MissionPool;
  plan: Pick<SeasonPlan, 'missions' | 'shuffled' | 'finaleId'>;
}

/** Uma missão da temporada e como os escudos dela aparecem. */
export interface ScheduledMission {
  mission: MissionDefinition;
  shields: ShieldReveal;
}

/**
 * As missões da temporada, na ordem: as do roteiro ou, sem uma lista própria, as da temporada do programa.
 * Com a ordem sorteada, a semente é a temporada (a ordem não muda entre simulações).
 */
export function missionSequence({ id, missionPool, plan }: MissionSource): readonly ScheduledMission[] {
  const planned = (plan.missions ?? []).flatMap(({ missionId, shields }) => {
    const mission = missionById(missionId);
    return mission ? [{ mission, shields }] : [];
  });
  const missions = planned.length ? planned : editionFor(missionPool).missions.map((mission) => ({ mission, shields: ShieldReveal.SEASON }));
  return plan.shuffled ? shuffle(seededRng(id), missions) : missions;
}

/** Missão de número `index` (0 = primeira da temporada); depois da última, recomeça como "revanche". */
export function missionFor(index: number, source: MissionSource): ScheduledMission {
  const sequence = missionSequence(source);
  const { mission, shields } = sequence[index % sequence.length];
  const lap = Math.floor(index / sequence.length);
  if (lap === 0) return { mission, shields };
  const round = lap > 1 ? ` ${lap}` : '';
  return { mission: { ...mission, name: `${mission.name} (revanche${round})` }, shields };
}

/** Missão do último dia: a do roteiro ou a da temporada do programa (em MIX, sorteada com a semente da temporada). */
export function finaleFor({ id, missionPool, plan }: MissionSource): MissionDefinition {
  const planned = plan.finaleId ? finaleById(plan.finaleId) : undefined;
  if (planned) return planned;
  const { finale } = editionFor(missionPool);
  return finale.length === 1 ? finale[0] : shuffle(seededRng(`${id}:final`), finale)[0];
}

/** As missões que vêm com uma dinâmica usam os valores da versão do programa: libras no Reino Unido, dólares no resto. */
function isBritish(pool: MissionPool): boolean {
  return editionFor(pool).country === 'UK';
}

/** Missão dos espantalhos (dinâmica PARDON). */
export function pardonMissionFor(pool: MissionPool): MissionDefinition {
  return isBritish(pool) ? PARDON_MISSION_UK : PARDON_MISSION_US;
}

const [US_FUNERAL, UK_FUNERAL] = [US_S2, UK_S2].map((e) => e.missions.find((m) => m.key === 'funeral')!);

/** O funeral, no dia seguinte ao jantar do veneno. */
export function funeralFor(pool: MissionPool): CatalogMission {
  return isBritish(pool) ? UK_FUNERAL : US_FUNERAL;
}

const [US_SEER] = catalogued('US_S3', [US_SEASON_3_SEER]);
const [UK_SEER] = catalogued('UK_S3', [UK_SEASON_3_SEER]);

/** Missão do Vidente (dinâmica SEER). */
export function seerMissionFor(pool: MissionPool): CatalogMission {
  return isBritish(pool) ? UK_SEER : US_SEER;
}
