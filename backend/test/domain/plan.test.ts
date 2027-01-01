import { DYNAMIC_KEYS, newDynamics, planFrom, type SeasonDynamics } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { Season, type PlanChanges } from '../../src/domain/entities';
import { GamePhase, MissionEffect, PlayerRole, SeasonMode } from '../../src/domain/enums';
import { EDITIONS, editionFor, finaleById, finaleFor, missionById, missionFor, missionSequence, pardonMissionFor, seerMissionFor } from '../../src/domain/simulation/missions/catalog';
import { MissionDefinition } from '../../src/domain/simulation/missions/MissionContext';
import { fillMissingRelationships, RelationshipMatrix } from '../../src/domain/simulation/RelationshipMatrix';
import { seededRng } from '../../src/domain/simulation/random';
import { SimulationEngine, SimulationFlags } from '../../src/domain/simulation/SimulationEngine';
import { SimPlayer, traitsOf } from '../../src/domain/simulation/traits';

const seasonWith = (plan?: PlanChanges, mode: SeasonMode = SeasonMode.AUTOMATIC) => Season.create({ name: 'Castelo', ownerId: 'u', mode, plan });

function cast(size: number, traitors = 3): SimPlayer[] {
  const tags = [{ loyalty: 40 }, { aggression: 40, volatility: 35 }, { influence: 40, sociability: 20 }, { paranoia: 45 }, { deception: 40 }, {}];
  return Array.from({ length: size }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    role: i < traitors ? PlayerRole.TRAITOR : PlayerRole.FAITHFUL,
    behaviorIds: [],
    traits: traitsOf([tags[i % tags.length]]),
  }));
}

describe('catálogo de missões', () => {
  const real = EDITIONS.filter((e) => e.pool !== 'MIX');

  it('cada missão tem um id só dela, com a temporada de onde vem', () => {
    const ids = real.flatMap((e) => [...e.missions, ...e.finale].map((m) => m.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const edition of real) {
      for (const mission of edition.missions) expect(missionById(mission.id)).toBe(mission);
      for (const mission of edition.finale) expect(finaleById(mission.id)).toBe(mission);
    }
    // A mesma prova em duas versões são duas missões; uma final não entra na lista comum.
    expect(missionById('US_S3/cages')?.prizeAvailable).not.toBe(missionById('UK_S3/cages')?.prizeAvailable);
    expect(missionById('US_S3/helicopter')).toBeUndefined();
    // As misturadas usam as mesmas missões, com os mesmos ids.
    for (const mission of editionFor('MIX').missions) expect(missionById(mission.id)).toBe(mission);
  });

  it('cada missão declara exatamente o que pode deixar para a noite', () => {
    const missions: [string, MissionDefinition][] = [
      ...real.flatMap((e) => [...e.missions, ...e.finale].map((m) => [m.id, m] as [string, MissionDefinition])),
      ...(['US_S3', 'UK_S3'] as const).flatMap((pool) => [
        [`${pool} vidente`, seerMissionFor(pool)] as [string, MissionDefinition],
        [`${pool} perdão`, pardonMissionFor(pool)] as [string, MissionDefinition],
      ]),
    ];
    for (const [id, mission] of missions) {
      const seen = new Set<string>();
      for (let run = 0; run < 60; run++) {
        const players = cast([8, 12, 16, 20][run % 4]);
        const matrix = new RelationshipMatrix();
        fillMissingRelationships(matrix, players, seededRng(`m${run}`), 0.3);
        const flags: SimulationFlags = {};
        // Sem dinâmicas: a tentação também dá um escudo, e não é da missão.
        const engine = new SimulationEngine({ rng: seededRng(`${id}:${run}`), matrix, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: String, day: 3, flags, dynamics: {} });
        const { shieldIds, secretShieldIds } = engine.mission(mission);
        if (shieldIds.length) seen.add(secretShieldIds?.length ? MissionEffect.SECRET_SHIELDS : MissionEffect.SHIELDS);
        if (flags.dungeon) seen.add(MissionEffect.TARGETS);
        if (flags.noMurderDay) seen.add(MissionEffect.NO_MURDER);
        if (flags.poisonArmedDay) seen.add(MissionEffect.POISON);
        if (flags.fireCircle) seen.add(MissionEffect.FIRE_CIRCLE);
      }
      expect([id, [...seen].sort()]).toEqual([id, [...mission.effects].sort()]);
    }
  });
});

describe('roteiro de uma temporada', () => {
  it('as missões escolhidas saem na ordem, cada uma com o seu ajuste de escudos, e recomeçam como revanche', () => {
    const season = seasonWith({
      missions: [
        { missionId: 'UK_S1/sheep', shields: 'SECRET' },
        { missionId: 'US_S3/cages', shields: 'SECRET' },
        { missionId: 'UK_S3/cages', shields: 'EXPOSED' },
      ],
      finaleId: 'US_S1/loch-glass',
    });
    expect([0, 1, 2, 3].map((i) => missionFor(i, season)).map(({ mission, shields }) => [mission.key, mission.origin, shields])).toEqual([
      // As ovelhas não dão escudo: não há o que esconder.
      ['sheep', 'Reino Unido T1', 'SEASON'],
      ['cages', 'EUA T3', 'SECRET'],
      ['cages', 'Reino Unido T3', 'EXPOSED'],
      ['sheep', 'Reino Unido T1', 'SEASON'],
    ]);
    expect(missionFor(3, season).mission.name).toContain('(revanche)');
    expect(finaleFor(season).key).toBe('loch-glass');
  });

  it('sorteada, a ordem é uma só para a temporada inteira', () => {
    const season = seasonWith({ shuffled: true });
    const order = () => missionSequence(season).map(({ mission }) => mission.key);
    expect(order()).toEqual(order());
    expect([...order()].sort()).toEqual(editionFor('US_S3').missions.map((m) => m.key).sort());
    // Outra temporada, outro sorteio (dez delas não saem todas iguais).
    expect(new Set(Array.from({ length: 10 }, () => missionSequence(seasonWith({ shuffled: true })).map(({ mission }) => mission.key).join())).size).toBeGreaterThan(1);
  });

  it('muda só a parte pedida e confere cada item', () => {
    const season = seasonWith();
    expect(season.plan).toEqual(planFrom('US_S3'));
    season.configureSimulation({ plan: { missions: [{ missionId: 'US_S2/bog', shields: 'EXPOSED' }] } });
    season.configureSimulation({ plan: { dynamics: { HIDDEN_SHIELDS: { chance: 40 } } } });
    season.configureSimulation({ chaos: 10 });
    expect(season.plan).toEqual({ missions: [{ missionId: 'US_S2/bog', shields: 'EXPOSED' }], shuffled: false, finaleId: null, dynamics: { HIDDEN_SHIELDS: { chance: 40 } } });

    const refuse = (plan: PlanChanges) => expect(() => season.configureSimulation({ plan }));
    refuse({ missions: [] }).toThrow(/pelo menos uma missão/);
    refuse({ missions: [{ missionId: 'US_S9/nada', shields: 'SEASON' }] }).toThrow(/desconhecida/);
    refuse({ missions: ['SEASON', 'SECRET'].map((shields) => ({ missionId: 'US_S3/cages', shields: shields as 'SEASON' })) }).toThrow('"As Gaiolas" já está no roteiro');
    refuse({ finaleId: 'US_S3/cages' }).toThrow(/final desconhecida/);
    refuse({ dynamics: { ROOMS: { moves: 6 } } }).toThrow(/vai de 0 a 5/);
    expect(season.plan.missions).toHaveLength(1);
    // De volta ao roteiro do programa.
    season.configureSimulation({ plan: { missions: null } });
    expect(missionSequence(season)).toHaveLength(editionFor('US_S3').missions.length);
  });

  it('trocar de base leva o roteiro junto, e o que vier no mesmo pedido vale por cima', () => {
    const season = seasonWith({ missions: [{ missionId: 'US_S3/cages', shields: 'SEASON' }] });
    season.configureSimulation({ missionPool: 'US_S3' });
    expect(season.plan.missions).toHaveLength(1);
    season.configureSimulation({ missionPool: 'MIX' });
    expect(season.plan).toEqual(planFrom('MIX'));
    season.configureSimulation({ missionPool: 'UK_S1', plan: { shuffled: true } });
    expect(season.plan).toEqual({ ...planFrom('UK_S1'), shuffled: true });
  });

  it('depois do início, nada do roteiro muda (repetir o que já está gravado não é mudar)', () => {
    const season = seasonWith({ dynamics: { PARDON: {} } });
    season.start(1, GamePhase.ARRIVAL);
    season.configureSimulation({ missionPool: 'US_S3', plan: { dynamics: { PARDON: {} }, missions: null } });
    expect(() => season.configureSimulation({ plan: { dynamics: {} } })).toThrow(/antes do início/);
    expect(() => season.configureSimulation({ missionPool: 'UK_S1' })).toThrow(/antes do início/);
    // Quem lê a temporada recebe uma cópia: mexer nela não muda o roteiro.
    season.toJSON().plan.dynamics.SEER = {};
    expect(season.dynamics).toEqual({ PARDON: {} });
  });

  it('os cômodos só valem no modo Jogador', () => {
    const plan = { dynamics: { ROOMS: {} } };
    expect(seasonWith(plan, SeasonMode.PLAYER).dynamics).toEqual({ ROOMS: { moves: 1, hints: true } });
    expect(seasonWith(plan).dynamics).toEqual({});
  });
});

describe('o motor só faz o que está no roteiro', () => {
  /** Joga o mesmo dia muitas vezes e conta o que aconteceu. */
  function tries(dynamics: SeasonDynamics, act: (engine: SimulationEngine, flags: SimulationFlags) => boolean, setUp: (matrix: RelationshipMatrix, players: SimPlayer[]) => void = () => {}, size = 14): number {
    let happened = 0;
    for (let run = 0; run < 80; run++) {
      const players = cast(size);
      const matrix = new RelationshipMatrix();
      fillMissingRelationships(matrix, players, seededRng(`m${run}`), 0.2);
      setUp(matrix, players);
      const flags: SimulationFlags = {};
      const engine = new SimulationEngine({ rng: seededRng(`r${run}`), matrix, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: String, day: 5, chaos: 1, flags, dynamics });
      if (act(engine, flags)) happened++;
    }
    return happened;
  }
  const all = newDynamics(DYNAMIC_KEYS);
  const without = (key: keyof SeasonDynamics): SeasonDynamics => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));
  const fond = (matrix: RelationshipMatrix, players: SimPlayer[]) => {
    for (const a of players) for (const b of players) if (a !== b) matrix.set(a.id, b.id, { trust: 90, liking: 95, hatred: 0 });
    matrix.setAllied(players[3].id, players[4].id, true);
  };

  it('a tentação, os segredos, a confissão, as desistências, os caixões e os embates acontecem com a dinâmica e somem sem ela', () => {
    const wheel = missionById('US_S1/wheel')!;
    const context = { originalTraitors: 3, recruitmentsSoFar: 0, declinedIds: [], recruitedLastNight: false };
    const scenes: [keyof SeasonDynamics, Parameters<typeof tries>[1], Parameters<typeof tries>[2]?, number?][] = [
      ['TEMPTATION', (engine, flags) => (engine.mission(wheel), !!flags.temptationUsed)],
      ['SECRET_BONDS', (engine, flags) => (engine.breakfast({}), !!flags.revealedBonds?.length), fond],
      ['WITHDRAWALS', (engine) => !!engine.breakfast({}).withdrawnId],
      ['COFFINS', (engine, flags) => (engine.traitorsMeeting(context), !!flags.coffins)],
      ['CONFESSION', (engine, flags) => (engine.endgame(), !!flags.confessionUsed), fond, 5],
      ['RIVALRY', (engine, flags) => (engine.roundTable(), !!flags.rivalry)],
    ];
    for (const [key, act, setUp, size] of scenes) {
      expect([key, tries(all, act, setUp, size) > 0]).toEqual([key, true]);
      expect([key, tries(without(key), act, setUp, size)]).toEqual([key, 0]);
    }
  });
});
