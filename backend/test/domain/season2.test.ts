import { FIRE_CIRCLE_VULNERABLE } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { GamePhase, PlayerRole, SimulationEventKind } from '../../src/domain/enums';
import { isDinnerNight, isFuneralDay, pausedAt, specialMoment } from '../../src/domain/simulation/finale';
import { editionFor, funeralFor, missionById } from '../../src/domain/simulation/missions/catalog';
import { vulnerableCount } from '../../src/domain/simulation/missions/fireCircle';
import type { MissionQuestion } from '../../src/domain/simulation/missions/MissionContext';
import { fillMissingRelationships, RelationshipMatrix } from '../../src/domain/simulation/RelationshipMatrix';
import { pickOne, seededRng } from '../../src/domain/simulation/random';
import { ScenePause, SimulationEngine, SimulationFlags } from '../../src/domain/simulation/SimulationEngine';
import { SimPlayer, traitsOf } from '../../src/domain/simulation/traits';

const HUMAN = 'p5';

function cast(size: number, humanTraitor = false): SimPlayer[] {
  const tags = [{ loyalty: 40 }, { aggression: 40 }, { influence: 40, sociability: 20 }, { paranoia: 45 }, { deception: 40 }, {}];
  return Array.from({ length: size }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    role: i < 2 || (humanTraitor && `p${i}` === HUMAN) ? PlayerRole.TRAITOR : PlayerRole.FAITHFUL,
    behaviorIds: [],
    traits: traitsOf([tags[i % tags.length]]),
  }));
}

function engineFor(players: SimPlayer[], seed: string, flags: SimulationFlags, day: number, humanId?: string): SimulationEngine {
  const matrix = new RelationshipMatrix();
  fillMissingRelationships(matrix, players, seededRng(`m:${seed}`), 0.3);
  return new SimulationEngine({ rng: seededRng(seed), matrix, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: (n) => `$${n}`, day, flags, humanId, dynamics: {} });
}

type Answer = (question: MissionQuestion) => string;

/** Joga uma cena até o fim como a API faz: a cada resposta, tudo de novo com o mesmo sorteio. */
function play<T extends { pending?: ScenePause }>(run: (answers: string[]) => T, answer: Answer): { result: T; asked: string[] } {
  const answers: string[] = [];
  const asked: string[] = [];
  for (let step = 0; step < 60; step++) {
    const result = run(answers);
    if (!result.pending) return { result, asked };
    const { question } = result.pending;
    asked.push(question.id);
    answers.push(answer(question));
  }
  throw new Error('a cena não terminou');
}

const randomly = (seed: string): Answer => {
  const rng = seededRng(`r:${seed}`);
  return (q) => pickOne(rng, q.options)!.id;
};

const DINNER_DAY = 4;

/** O jantar inteiro; devolve a memória da temporada na manhã seguinte e o que foi narrado. */
function dine(seed: string, options: { size?: number; humanTraitor?: boolean; answer?: Answer; human?: boolean } = {}) {
  const { size = 12, humanTraitor = false, answer = randomly(seed), human = true } = options;
  let last!: { engine: SimulationEngine; flags: SimulationFlags; players: SimPlayer[] };
  const { asked } = play((answers) => {
    const players = cast(size, humanTraitor);
    const flags: SimulationFlags = { poisonArmedDay: DINNER_DAY };
    const engine = engineFor(players, seed, flags, DINNER_DAY, human ? HUMAN : undefined);
    last = { engine, flags, players };
    return engine.dinner(answers);
  }, answer);
  return { ...last, asked, dinner: last.flags.dinner! };
}

describe('missões da 2ª temporada americana', () => {
  it('todas (e a final) perguntam algo ao jogador e terminam com prêmio dentro do limite', () => {
    const { missions, finale } = editionFor('US_S2');
    for (const mission of [...missions, ...finale]) {
      for (let run = 0; run < 25; run++) {
        const seed = `${mission.id}:${run}`;
        const { result, asked } = play((answers) => engineFor(cast([6, 9, 12, 20][run % 4]), seed, {}, 3, HUMAN).mission(mission, answers), randomly(seed));
        expect([mission.id, asked.length > 0]).toEqual([mission.id, true]);
        expect(result.prizeEarned).toBeGreaterThanOrEqual(0);
        expect(result.prizeEarned).toBeLessThanOrEqual(mission.prizeAvailable);
      }
    }
  });

  it('sem jogador humano, nenhuma para', () => {
    for (const mission of editionFor('US_S2').missions) expect(engineFor(cast(12), mission.id, {}, 3).mission(mission).pending).toBeUndefined();
  });
});

describe('o jantar do veneno', () => {
  it('só na noite do cemitério, uma vez, com Traidores no jogo e assassinatos ainda valendo', () => {
    expect(isDinnerNight({ poisonArmedDay: 4 }, 4, 12, 2)).toBe(true);
    expect(isDinnerNight({ poisonArmedDay: 4 }, 5, 12, 2)).toBe(false);
    expect(isDinnerNight({ poisonArmedDay: 4 }, 4, 5, 2)).toBe(false);
    expect(isDinnerNight({ poisonArmedDay: 4 }, 4, 12, 0)).toBe(false);
    const { flags } = dine('uma-vez');
    expect(isDinnerNight(flags, DINNER_DAY, 12, 2)).toBe(false);
    // Já servido, o momento continua sendo o jantar.
    expect(specialMoment(flags, DINNER_DAY, GamePhase.TRAITORS_MEETING, 12, 2)).toBe('DINNER');
  });

  it('várias pessoas vêm oferecer algo ao jogador; um Traidor envenena um Fiel à vista de todos', () => {
    for (let run = 0; run < 60; run++) {
      const { dinner, asked, engine, players } = dine(`jantar${run}`);
      expect(asked.filter((id) => id === 'dinner-offer')).toHaveLength(3);
      const role = (id: string) => players.find((p) => p.id === id)!.role;
      expect([role(dinner.poisonerId), role(dinner.victimId)]).toEqual([PlayerRole.TRAITOR, PlayerRole.FAITHFUL]);
      expect(dinner.gifts.some((g) => g.fromId === dinner.poisonerId && g.toId === dinner.victimId)).toBe(true);
      // Há outras gentilezas para confundir, e só o segredo (de quem envenenou) conta a verdade.
      expect(dinner.gifts.length).toBeGreaterThan(1);
      const told = engine.events.filter((e) => e.text.includes('havia veneno'));
      expect(told.map((e) => [e.kind, e.playerIds])).toEqual([[SimulationEventKind.SECRET, [dinner.poisonerId, dinner.victimId]]]);
    }
  });

  it('quem recusa tudo não é envenenado(a); quem aceita tudo pode ser', () => {
    const always = (choice: string): Answer => (q) => (q.id === 'dinner-offer' ? choice : 'nobody');
    const poisoned = (choice: string) => Array.from({ length: 80 }, (_, i) => dine(`risco${i}`, { answer: always(choice) }).dinner.victimId).filter((id) => id === HUMAN).length;
    expect(poisoned('refuse')).toBe(0);
    expect(poisoned('accept')).toBeGreaterThan(0);
  });

  it('com o jogador Traidor, é ele quem escolhe a vítima e o disfarce, e alguém sempre acaba bebendo', () => {
    let refused = 0;
    for (let run = 0; run < 40; run++) {
      const { dinner, asked } = dine(`traidor${run}`, { humanTraitor: true });
      expect(dinner.poisonerId).toBe(HUMAN);
      const tries = asked.filter((id) => id === 'dinner-victim').length;
      expect(tries).toBeLessThanOrEqual(3);
      if (tries > 1) refused++;
    }
    expect(refused).toBeGreaterThan(0);
  });
});

describe('a manhã seguinte e o funeral', () => {
  it('todos descem, o castelo descobre que há alguém envenenado, e só o funeral diz quem', () => {
    const { flags, players, dinner } = dine('manha');
    const engine = engineFor(players, 'cafe', flags, DINNER_DAY + 1, HUMAN);
    engine.breakfast({});
    expect(isFuneralDay(flags, DINNER_DAY + 1)).toBe(true);
    expect(engine.events.some((e) => e.kind === SimulationEventKind.MURDER)).toBe(false);
    const news = engine.events.find((e) => e.kind === SimulationEventKind.REVEAL)!;
    expect(news.text).toContain('envenenou alguém nesta mesa');
    expect(news.playerIds).not.toContain(dinner.victimId);
  });

  it('a votação decide: acertou, há antídoto e prêmio; errou, a pessoa envenenada morre e o prêmio some', () => {
    const results = new Set<boolean>();
    const mission = funeralFor('US_S2');
    for (let run = 0; run < 60; run++) {
      const { flags, players, dinner } = dine(`funeral${run}`);
      let engine!: SimulationEngine;
      let after!: SimulationFlags;
      const { result, asked } = play((answers) => {
        after = structuredClone(flags);
        engine = engineFor(players, `funeral${run}`, after, DINNER_DAY + 1, HUMAN);
        return engine.mission(mission, answers);
      }, randomly(`f${run}`));
      expect(asked.filter((id) => id === 'funeral-question')).toHaveLength(2);
      expect(asked.at(-1)).toBe('funeral-vote');

      const votes = engine.events.filter((e) => e.kind === SimulationEventKind.VOTE);
      expect(votes).toHaveLength(players.length);
      const saved = after.dinner!.saved!;
      results.add(saved);
      expect(result.prizeEarned).toBe(saved ? mission.prizeAvailable : 0);
      expect(result.killedId).toBe(saved ? undefined : dinner.victimId);
      expect(isFuneralDay(after, DINNER_DAY + 1)).toBe(false);
      // As perguntas nunca tiram da lista quem bebeu o veneno (isso entregaria a resposta).
      const cleared = engine.events.filter((e) => e.text.includes('da lista.') && e.text.includes('acertou')).flatMap((e) => e.playerIds.slice(1));
      expect(cleared).not.toContain(dinner.victimId);
    }
    expect([...results].sort()).toEqual([false, true]);
  });

  it('sem jantar na véspera, ninguém morre no funeral', () => {
    for (let run = 0; run < 20; run++) {
      const flags: SimulationFlags = {};
      expect(engineFor(cast(12), `solto${run}`, flags, 6).mission(funeralFor('UK_S2')).killedId).toBeUndefined();
      expect(flags.dinner).toBeUndefined();
    }
  });
});

describe('o Círculo de Fogo', () => {
  it('a dupla mais rápida da floresta começa, e cada pessoa salva salva a próxima até restarem cinco', () => {
    for (let run = 0; run < 40; run++) {
      const players = cast(12);
      const flags: SimulationFlags = {};
      const { shieldIds } = engineFor(players, `floresta${run}`, flags, 7).mission(missionById('US_S2/bog')!);
      expect(flags.fireCircle).toEqual({ day: 7, starterIds: shieldIds });
      expect(shieldIds).toHaveLength(2);

      const engine = engineFor(players, `circulo${run}`, flags, 7);
      expect(engine.fireCircle()).toEqual({});
      const passes = engine.events.filter((e) => /acende/.test(e.text) && /salvo/.test(e.text) && !/escudo/.test(e.text)).map((e) => e.playerIds);
      expect(passes).toHaveLength(12 - 2 - FIRE_CIRCLE_VULNERABLE);
      expect(passes[0].slice(0, 2).sort()).toEqual([...shieldIds].sort());
      passes.slice(1).forEach(([holder], i) => expect(holder).toBe(passes[i].at(-1)));
      const dark = flags.dungeon!.playerIds;
      expect(dark).toHaveLength(FIRE_CIRCLE_VULNERABLE);
      expect(dark.some((id) => shieldIds.includes(id) || passes.some((p) => p.includes(id)))).toBe(false);
      // À noite, só quem ficou no escuro pode ser assassinado(a).
      const night = engineFor(players, `noite${run}`, flags, 7).traitorsMeeting({ originalTraitors: 2, recruitmentsSoFar: 0, declinedIds: [], recruitedLastNight: false });
      expect(dark).toContain(night.murderTargetId);
    }
  });

  it('o jogador com o fogo escolhe quem salvar; no escuro, pode pedir por si', () => {
    const run = (starterIds: string[]) =>
      play((answers) => engineFor(cast(12), 'jogador', { fireCircle: { day: 7, starterIds } }, 7, HUMAN).fireCircle(answers), randomly('c')).asked;
    expect(run([HUMAN, 'p6'])).toEqual(['circle-save']);
    expect(run(['p6', 'p7'])[0]).toBe('circle-plea');
  });

  it('com pouca gente, metade fica no escuro; só Traidores no escuro, ninguém morre', () => {
    expect([9, 6, 5, 4, 1].map(vulnerableCount)).toEqual([5, 5, 3, 2, 1]);
    const players = cast(3);
    const flags: SimulationFlags = { fireCircle: { day: 7, starterIds: ['p2', 'p0'] } };
    engineFor(players, 'so-traidores', flags, 7).fireCircle();
    expect(flags).toMatchObject({ noMurderDay: 7 });
    expect(flags.dungeon).toBeUndefined();
  });
});

it('a pergunta parada é da fase que perguntou (as antigas, sem fase, são da missão)', () => {
  const pending = { day: 3, answers: [], question: { id: 'q', prompt: '', playerIds: [], options: [] }, preview: [] };
  expect(pausedAt({ pendingMission: pending }, 3, GamePhase.MISSION)).toBe(pending);
  expect(pausedAt({ pendingMission: pending }, 3, GamePhase.ROUND_TABLE)).toBeUndefined();
  expect(pausedAt({ pendingMission: { ...pending, phase: GamePhase.ROUND_TABLE } }, 3, GamePhase.ROUND_TABLE)).toBeDefined();
  expect(pausedAt({ pendingMission: pending }, 4, GamePhase.MISSION)).toBeUndefined();
});
