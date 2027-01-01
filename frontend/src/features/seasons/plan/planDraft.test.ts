import type { SeasonDynamics } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import type { EditionsGuide } from '../../../domain/models';
import { fixtures } from '../../../test/fakeApi';
import {
  activeDynamics,
  byKind,
  chosenMissions,
  followsProgram,
  hasOwnMissions,
  isPlayable,
  missionCatalog,
  moved,
  planSummary,
  programPlan,
  shieldOptions,
  toggleMission,
  withDynamic,
  withMissions,
  type PlanDraft,
} from './planDraft';

const catalog = missionCatalog(fixtures.editions as EditionsGuide);
const base = programPlan('US_S3');
const ids = (draft: PlanDraft) => chosenMissions(draft, catalog).map((c) => c.mission.id);
const wickerMen = catalog.missions.get('US_S1/wicker-men')!;

describe('missões do roteiro', () => {
  it('o catálogo tem as missões de cada temporada do programa, sem as repetidas da misturada', () => {
    expect(catalog.seasons).toHaveLength(7);
    expect(catalog.seasons.map((s) => s.pool)).not.toContain('MIX');
    expect(catalog.missions.size).toBe(catalog.seasons.reduce((n, s) => n + s.missions.length, 0));
    // As finais e a do Vidente não são missões comuns: entram por outro caminho.
    expect(catalog.missions.has('US_S3/helicopter')).toBe(false);
    expect(catalog.missions.has('US_S3/seer')).toBe(false);
  });

  it('sem lista própria valem as do programa; mexer nelas cria a lista, e desfazer volta ao programa', () => {
    expect(ids(base)).toEqual(catalog.programs.get('US_S3')!.missions.map((m) => m.id));
    const more = withMissions(base, catalog, toggleMission(chosenMissions(base, catalog), wickerMen));
    expect(more.plan.missions?.at(-1)).toEqual({ missionId: 'US_S1/wicker-men', shields: 'SEASON' });
    expect(ids(more)).toHaveLength(ids(base).length + 1);
    expect(followsProgram(more)).toBe(false);
    const undone = withMissions(more, catalog, toggleMission(chosenMissions(more, catalog), wickerMen));
    expect(undone.plan.missions).toBeNull();
    expect(followsProgram(undone)).toBe(true);
  });

  it('a mesma lista com um escudo diferente já não é a do programa', () => {
    const [first, ...rest] = chosenMissions(base, catalog);
    expect(withMissions(base, catalog, [{ ...first, shields: 'SECRET' }, ...rest]).plan.missions?.[0].shields).toBe('SECRET');
  });

  it('missão que saiu do catálogo não aparece', () => {
    const missions = [{ missionId: 'US_S9/apagada', shields: 'SEASON' as const }, { missionId: wickerMen.id, shields: 'SECRET' as const }];
    expect(chosenMissions({ ...base, plan: { ...base.plan, missions } }, catalog)).toEqual([{ mission: wickerMen, shields: 'SECRET' }]);
  });

  it('muda um item de lugar', () => {
    expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moved(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
  });

  it('sabe quando há algo montado à mão e quando dá para jogar', () => {
    const empty = { ...base.plan, missions: [] };
    expect([isPlayable(base.plan), isPlayable(empty)]).toEqual([true, false]);
    expect([hasOwnMissions(base.plan), hasOwnMissions(empty), hasOwnMissions({ ...base.plan, finaleId: 'US_S1/loch-glass' })]).toEqual([false, false, true]);
  });

  it('a opção padrão de escudo diz o que vale na temporada', () => {
    const standard = (dynamics: SeasonDynamics) => shieldOptions(wickerMen, dynamics)[0].label;
    expect(standard({})).toBe('Padrão: expostos');
    expect(standard({ HIDDEN_SHIELDS: { chance: 40 } })).toBe('Padrão: 40% em segredo');
    expect(standard({ HIDDEN_SHIELDS: { chance: 100 } })).toBe('Padrão: em segredo');
  });

  it('na missão em que quem pega o escudo guarda segredo, exposto é só para o público', () => {
    const labels = (dynamics: SeasonDynamics) => shieldOptions(catalog.missions.get('US_S4/fountain')!, dynamics).map((o) => o.label);
    expect(labels({})).toEqual(['Padrão: só o público vê', 'Só o público vê', 'Nem o público vê']);
    expect(labels({ HIDDEN_SHIELDS: { chance: 40 } })[0]).toBe('Padrão: 40% em segredo');
  });
});

describe('dinâmicas do roteiro', () => {
  it('liga com os ajustes iniciais, ajusta e desliga, sem mexer nas outras', () => {
    const on = withDynamic(base, 'HIDDEN_SHIELDS', {});
    expect(on.plan.dynamics.HIDDEN_SHIELDS).toEqual({ chance: 25 });
    const tuned = withDynamic(on, 'HIDDEN_SHIELDS', { chance: 60 });
    expect(tuned.plan.dynamics).toEqual({ ...base.plan.dynamics, HIDDEN_SHIELDS: { chance: 60 } });
    expect(withDynamic(tuned, 'HIDDEN_SHIELDS', null).plan.dynamics).toEqual(base.plan.dynamics);
  });

  it('separa por tipo e só mostra as que valem no modo da temporada', () => {
    const withRooms = withDynamic(base, 'ROOMS', {});
    expect(activeDynamics(withRooms.plan, 'AUTOMATIC')).not.toContain('ROOMS');
    const groups = byKind(activeDynamics(withRooms.plan, 'PLAYER'));
    expect(groups.map((g) => g.kind)).toEqual(['POWER', 'TWIST', 'EVENT', 'PLAYER']);
    expect(groups[0].keys).toEqual(['SEER', 'PARDON']);
    expect(byKind([])).toEqual([]);
  });

  it('resume o roteiro em poucas palavras', () => {
    expect(planSummary(base, 'AUTOMATIC')).toBe('missões: EUA · 3ª temporada, 8 dinâmicas');
    const own: PlanDraft = { ...base, plan: { ...base.plan, missions: [{ missionId: wickerMen.id, shields: 'SEASON' }], dynamics: { PARDON: {} } } };
    expect(planSummary(own, 'AUTOMATIC')).toBe('1 missão escolhida, 1 dinâmica');
    expect(planSummary({ ...own, plan: { ...own.plan, dynamics: { ROOMS: { moves: 1, hints: true } } } }, 'AUTOMATIC')).toBe('1 missão escolhida, sem dinâmicas');
  });
});
