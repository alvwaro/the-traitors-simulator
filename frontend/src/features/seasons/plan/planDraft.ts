import {
  completeDynamics,
  DYNAMIC_KEYS,
  DynamicKind,
  DYNAMICS,
  dynamicsInMode,
  planFrom,
  type DynamicKey,
  type SeasonDynamics,
  type SeasonPlan,
  type ShieldReveal,
} from '@traitors/shared';
import type { SeasonMode } from '../../../domain/enums';
import { missionPoolLabel } from '../../../domain/labels';
import type { Edition, EditionMission, EditionsGuide, MissionPool } from '../../../domain/models';
import { plural } from '../../../lib/text';

/** O que a área de missões e dinâmicas edita: a temporada do programa que serve de base e o roteiro. */
export interface PlanDraft {
  missionPool: MissionPool;
  plan: SeasonPlan;
}

/** O roteiro igual ao de uma temporada do programa. */
export const programPlan = (missionPool: MissionPool): PlanDraft => ({ missionPool, plan: planFrom(missionPool) });

// ---------------------------------------------------------------------------------------------
// Missões
// ---------------------------------------------------------------------------------------------

/** As missões que cada temporada do programa tem: as comuns, na ordem em que foram ao ar, e as do último dia. */
interface ProgramMissions {
  pool: MissionPool;
  label: string;
  missions: EditionMission[];
  finales: EditionMission[];
}

/** O catálogo de missões, tirado do guia das temporadas. */
export interface MissionCatalog {
  /** As temporadas do programa, sem a misturada (que só repete as missões das outras). */
  seasons: ProgramMissions[];
  /** O que cada base traz (aqui, com a misturada). */
  programs: ReadonlyMap<MissionPool, ProgramMissions>;
  /** As missões comuns, pelo id. */
  missions: ReadonlyMap<string, EditionMission>;
}

export function missionCatalog({ editions }: EditionsGuide): MissionCatalog {
  const ofKind = (edition: Edition, kind: EditionMission['kind']) => edition.missions.filter((m) => m.kind === kind);
  const programs = editions.map((e) => ({ pool: e.pool, label: e.label, missions: ofKind(e, 'REGULAR'), finales: ofKind(e, 'FINALE') }));
  const seasons = programs.filter((p) => p.pool !== 'MIX');
  return {
    seasons,
    programs: new Map(programs.map((p) => [p.pool, p])),
    missions: new Map(seasons.flatMap((s) => s.missions).map((m) => [m.id, m])),
  };
}

/** Uma missão da temporada e como os escudos dela aparecem. */
export interface ChosenMission {
  mission: EditionMission;
  shields: ShieldReveal;
}

function programMissions(catalog: MissionCatalog, pool: MissionPool): ChosenMission[] {
  return (catalog.programs.get(pool)?.missions ?? []).map((mission) => ({ mission, shields: 'SEASON' }));
}

/** As missões da temporada, na ordem: as escolhidas ou, sem uma lista própria, as da temporada do programa. */
export function chosenMissions({ missionPool, plan }: PlanDraft, catalog: MissionCatalog): ChosenMission[] {
  if (!plan.missions) return programMissions(catalog, missionPool);
  return plan.missions.flatMap(({ missionId, shields }) => {
    const mission = catalog.missions.get(missionId);
    return mission ? [{ mission, shields }] : [];
  });
}

/** Troca as missões. Se a lista voltar a ser igual à do programa, a temporada volta a seguir a dele. */
export function withMissions(draft: PlanDraft, catalog: MissionCatalog, chosen: readonly ChosenMission[]): PlanDraft {
  const program = programMissions(catalog, draft.missionPool);
  const unchanged = chosen.length === program.length && chosen.every((c, i) => c.mission.id === program[i].mission.id && c.shields === program[i].shields);
  const missions = unchanged ? null : chosen.map(({ mission, shields }) => ({ missionId: mission.id, shields }));
  return { ...draft, plan: { ...draft.plan, missions } };
}

/** Põe a missão no fim da lista ou, se ela já estiver lá, tira. */
export function toggleMission(chosen: readonly ChosenMission[], mission: EditionMission): ChosenMission[] {
  const others = chosen.filter((c) => c.mission.id !== mission.id);
  return others.length < chosen.length ? others : [...chosen, { mission, shields: 'SEASON' }];
}

/** A lista com o item de `from` na posição `to`. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Há missões (ou uma final) escolhidas à mão, que se perdem ao trocar a lista inteira? */
export const hasOwnMissions = ({ missions, finaleId }: SeasonPlan) => !!missions?.length || finaleId !== null;

/** As missões, a ordem e a final são as da temporada do programa? */
export function followsProgram({ missionPool, plan }: PlanDraft): boolean {
  return plan.missions === null && plan.finaleId === null && plan.shuffled === planFrom(missionPool).shuffled;
}

/** O roteiro pode ser gravado? Enquanto se monta uma lista do zero, ela pode ficar vazia na tela. */
export const isPlayable = ({ missions }: SeasonPlan) => missions === null || missions.length > 0;

/** Quem fica com um escudo desta missão guarda segredo: ninguém do castelo sabe, só o público. */
export const keepsShieldsSecret = ({ effects }: EditionMission) => effects.includes('SECRET_SHIELDS');

/** As opções de escudo de uma missão; a padrão diz o que vale para a temporada agora. */
export function shieldOptions(mission: EditionMission, { HIDDEN_SHIELDS: hidden }: SeasonDynamics): { value: ShieldReveal; label: string }[] {
  const secret = keepsShieldsSecret(mission);
  let standard = secret ? 'só o público vê' : 'expostos';
  if (hidden) standard = hidden.chance === 100 ? 'em segredo' : `${hidden.chance}% em segredo`;
  return [
    { value: 'SEASON', label: `Padrão: ${standard}` },
    { value: 'EXPOSED', label: secret ? 'Só o público vê' : 'Sempre expostos' },
    { value: 'SECRET', label: secret ? 'Nem o público vê' : 'Sempre em segredo' },
  ];
}

// ---------------------------------------------------------------------------------------------
// Dinâmicas
// ---------------------------------------------------------------------------------------------

/** Os ajustes de uma dinâmica, sem saber qual é ela (os nomes vêm do registro). */
export type DynamicValues = Record<string, number | boolean>;

/** Liga (sem ajustes, com os iniciais), ajusta ou desliga (null) uma dinâmica. */
export function withDynamic(draft: PlanDraft, key: DynamicKey, values: DynamicValues | null): PlanDraft {
  const dynamics = completeDynamics({ ...draft.plan.dynamics, [key]: values ?? undefined });
  return { ...draft, plan: { ...draft.plan, dynamics } };
}

/** Separa as dinâmicas pelo que são (poderes, reviravoltas...), na ordem do registro; grupo vazio não entra. */
export function byKind(keys: readonly DynamicKey[]): { kind: DynamicKind; keys: DynamicKey[] }[] {
  return Object.values(DynamicKind)
    .map((kind) => ({ kind, keys: keys.filter((key) => DYNAMICS[key].kind === kind) }))
    .filter((group) => group.keys.length);
}

/** As dinâmicas ligadas que valem neste modo, na ordem do registro. */
export function activeDynamics(plan: SeasonPlan, mode: SeasonMode): DynamicKey[] {
  const active = dynamicsInMode(plan.dynamics, mode);
  return DYNAMIC_KEYS.filter((key) => active[key]);
}

/** Os cômodos do castelo têm uma área só deles (ver RoomsPanel): não entram na lista de dinâmicas. */
export const isListed = (key: DynamicKey) => DYNAMICS[key].kind !== DynamicKind.PLAYER;

/** As dinâmicas ligadas que a lista mostra. */
export const listedDynamics = (plan: SeasonPlan, mode: SeasonMode): DynamicKey[] => activeDynamics(plan, mode).filter(isListed);

/** O roteiro em poucas palavras: de onde vêm as missões (ou quantas foram escolhidas) e quantas dinâmicas há. */
export function planSummary({ missionPool, plan }: PlanDraft, mode: SeasonMode): string {
  const missions = plan.missions ? plural(plan.missions.length, 'missão escolhida', 'missões escolhidas') : `missões: ${missionPoolLabel[missionPool]}`;
  const dynamics = listedDynamics(plan, mode).length;
  return `${missions}, ${dynamics ? plural(dynamics, 'dinâmica', 'dinâmicas') : 'sem dinâmicas'}`;
}
