import { describe, expect, it } from 'vitest';
import {
  completeDynamics,
  DYNAMIC_KEYS,
  DYNAMICS,
  dynamicInMode,
  dynamicsFrom,
  dynamicsInMode,
  dynamicsProblem,
  MISSION_POOLS,
  newDynamics,
  planFrom,
  rebasePlan,
  samePlan,
  settingsOf,
  type SeasonPlan,
} from '../src';

const keys = (dynamics: object) => Object.keys(dynamics);

describe('dinâmicas da temporada', () => {
  it('cada temporada do programa traz as suas', () => {
    const everywhere = ['PARDON', 'TEMPTATION', 'RIVALRY', 'SECRET_BONDS', 'CONFESSION', 'WITHDRAWALS'];
    expect(keys(dynamicsFrom('US_S1'))).toEqual(everywhere);
    expect(keys(dynamicsFrom('UK_S3'))).toEqual(['SEER', ...everywhere]);
    for (const pool of ['US_S3', 'MIX'] as const) expect(keys(dynamicsFrom(pool)).sort()).toEqual(['COFFINS', 'SEER', ...everywhere].sort());
    // Escudo misterioso e cômodos ninguém traz: só entram à mão.
    for (const pool of MISSION_POOLS) expect(dynamicsFrom(pool)).not.toHaveProperty('HIDDEN_SHIELDS');
  });

  it('o registro descreve cada uma e todo valor inicial é válido', () => {
    for (const key of DYNAMIC_KEYS) {
      expect(DYNAMICS[key].name).toBeTruthy();
      // O resumo cabe numa linha da lista.
      expect(DYNAMICS[key].summary).toMatch(/^.{20,80}\.$/);
      expect(DYNAMICS[key].description).toBeTruthy();
      expect(dynamicsProblem(newDynamics([key]))).toBeNull();
      for (const [, setting] of settingsOf(key)) expect(setting.label).toBeTruthy();
    }
  });

  it('completa os ajustes que faltam e troca o que não vale mais pelo valor inicial', () => {
    expect(completeDynamics({ ROOMS: { moves: 3 }, SEER: {} })).toEqual({ SEER: {}, ROOMS: { moves: 3, hints: true } });
    expect(completeDynamics({ HIDDEN_SHIELDS: { chance: 0 } })).toEqual({ HIDDEN_SHIELDS: { chance: 25 } });
    expect(completeDynamics({ ANTIGA: {}, PARDON: { apagado: 1 } } as never)).toEqual({ PARDON: {} });
    expect(newDynamics([])).toEqual({});
  });

  it('diz o que está errado no que foi pedido', () => {
    expect(dynamicsProblem({ ROOMS: { moves: 0, hints: false }, HIDDEN_SHIELDS: { chance: 100 }, PARDON: undefined })).toBeNull();
    expect(dynamicsProblem({ DRAGOES: {} } as never)).toBe('Dinâmica desconhecida: DRAGOES');
    expect(dynamicsProblem({ PARDON: { chance: 10 } } as never)).toBe('O Poder do Perdão: ajuste desconhecido (chance)');
    expect(dynamicsProblem({ HIDDEN_SHIELDS: { chance: 101 } })).toBe('Escudo Misterioso: chance em cada missão vai de 5 a 100%');
    expect(dynamicsProblem({ ROOMS: { moves: 1.5 } })).toMatch(/vai de 0 a 5$/);
    expect(dynamicsProblem({ ROOMS: { hints: 1 } } as never)).toMatch(/é ligado ou desligado$/);
  });

  it('os cômodos só existem no modo Jogador', () => {
    const dynamics = newDynamics(['ROOMS', 'PARDON']);
    expect(dynamicInMode('ROOMS', 'AUTOMATIC')).toBe(false);
    expect(dynamicInMode('PARDON', 'AUTOMATIC')).toBe(true);
    expect(keys(dynamicsInMode(dynamics, 'AUTOMATIC'))).toEqual(['PARDON']);
    expect(dynamicsInMode(dynamics, 'PLAYER')).toEqual(dynamics);
  });
});

describe('roteiro da temporada', () => {
  it('começa igual ao da temporada do programa (as misturadas, em ordem sorteada)', () => {
    expect(planFrom('US_S3')).toEqual({ missions: null, shuffled: false, finaleId: null, dynamics: dynamicsFrom('US_S3') });
    expect(planFrom('MIX').shuffled).toBe(true);
  });

  it('trocar de base troca as missões e só as dinâmicas que mudam de uma para a outra', () => {
    const mine: SeasonPlan = {
      missions: [{ missionId: 'US_S3/cages', shields: 'SECRET' }],
      shuffled: true,
      finaleId: 'US_S4/leap-of-faith',
      dynamics: { SEER: {}, COFFINS: {}, ROOMS: { moves: 4, hints: false } },
    };
    const british = rebasePlan(mine, 'US_S3', 'UK_S3');
    expect(british).toMatchObject({ missions: null, shuffled: false, finaleId: null });
    // Os caixões eram só da americana; o perdão, tirado à mão, continua fora; os cômodos ficam com os ajustes.
    expect(british.dynamics).toEqual({ SEER: {}, ROOMS: { moves: 4, hints: false } });
    expect(rebasePlan(british, 'UK_S3', 'US_S1').dynamics).toEqual({ ROOMS: { moves: 4, hints: false } });
    expect(rebasePlan(planFrom('US_S1'), 'US_S1', 'MIX')).toEqual(planFrom('MIX'));
    expect(rebasePlan(mine, 'US_S3', 'US_S3')).toBe(mine);
  });

  it('compara dois roteiros sem ligar para a ordem das chaves', () => {
    const a: SeasonPlan = { ...planFrom('US_S1'), missions: [{ missionId: 'x', shields: 'SEASON' }, { missionId: 'y', shields: 'SECRET' }], dynamics: { ROOMS: { moves: 1, hints: true }, SEER: {} } };
    const b: SeasonPlan = { dynamics: { SEER: {}, ROOMS: { hints: true, moves: 1 } }, finaleId: null, shuffled: false, missions: [{ shields: 'SEASON', missionId: 'x' }, { shields: 'SECRET', missionId: 'y' }] };
    expect(samePlan(a, b)).toBe(true);
    expect(samePlan(a, { ...b, missions: [...b.missions!].reverse() })).toBe(false);
    expect(samePlan(a, { ...b, missions: null })).toBe(false);
    expect(samePlan(a, { ...b, dynamics: { SEER: {}, ROOMS: { moves: 2, hints: true } } })).toBe(false);
  });
});
