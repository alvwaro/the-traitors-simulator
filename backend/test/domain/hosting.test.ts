import { blindfoldCue, HostPersona, type HostMoment } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { HOST_SCRIPTS } from '../../../shared/src/hostScripts';
import { HumanRole, PlayerRole } from '../../src/domain/enums';
import type { NarratedEvent } from '../../src/domain/simulation/narration';
import { seededRng } from '../../src/domain/simulation/random';
import { fillMissingRelationships, RelationshipMatrix } from '../../src/domain/simulation/RelationshipMatrix';
import { EngineOptions, SimulationEngine } from '../../src/domain/simulation/SimulationEngine';
import { SimPlayer, traitsOf } from '../../src/domain/simulation/traits';

const PRESENTER = { persona: HostPersona.THEATRICAL, seed: 'temporada', prize: 'R$ 100.000' };

function cast(size: number, traitors = 0): SimPlayer[] {
  return Array.from({ length: size }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    role: i < traitors ? PlayerRole.TRAITOR : PlayerRole.FAITHFUL,
    behaviorIds: [],
    traits: traitsOf([{ sociability: i * 3, deception: (i % 4) * 10 }]),
  }));
}

function engineFor(size: number, seed: string, extra: Partial<EngineOptions> = {}, traitors = 0): SimulationEngine {
  const everyone = cast(size, traitors);
  const matrix = new RelationshipMatrix();
  fillMissingRelationships(matrix, everyone, seededRng(seed), 0);
  return new SimulationEngine({ rng: seededRng(seed), matrix, everyone, activeIds: everyone.map((p) => p.id), phrases: [], money: String, day: 1, dynamics: {}, ...extra });
}

const host = (events: readonly NarratedEvent[]) => events.filter((e) => e.kind === 'HOST');
const story = (events: readonly NarratedEvent[]) => events.filter((e) => e.kind !== 'HOST');
/** O que o jogador do usuário percebe de olhos vendados. */
const felt = (events: readonly NarratedEvent[], id: string) => events.filter((e) => !e.isPrivate || e.playerIds.includes(id));

/** De qual momento é a fala (null: não é uma das de depois da abertura). */
function momentOfLine(text: string): HostMoment | null {
  const plain = (s: string) => s.replace(/\{(?:user|victim)\}/g, '*').replace(/\{count\}|\d+/g, '#');
  const found = Object.entries(HOST_SCRIPTS[PRESENTER.persona].remarks).find(([, lines]) => lines.some((line) => plain(line) === plain(text)));
  return (found?.[0] as HostMoment) ?? null;
}

describe('quem apresenta não muda o jogo', () => {
  it('mesma semente, com e sem apresentador(a): os mesmos acontecimentos, votos e papéis', () => {
    const play = (presenter: EngineOptions['presenter']) => {
      const early = engineFor(12, 'jogo', { presenter });
      early.arrival();
      const arrived = early.events.length;
      const traitorIds = early.selectTraitors();
      const later = engineFor(12, 'jogo', { presenter, day: 3 }, 3);
      later.breakfast({ murderedId: 'p9' });
      const table = later.roundTable();
      const end = engineFor(5, 'fim', { presenter, day: 9 }, 2);
      const rounds = end.endgame();
      return { arrival: story(early.events.slice(0, arrived)), traitorIds, day: story(later.events), table, final: story(end.events), rounds };
    };
    expect(play(PRESENTER)).toEqual(play(undefined));
  });
});

describe('a chegada com apresentador(a)', () => {
  it('os portões se abrem, a cena acontece em frente ao castelo e só depois o elenco se conhece', () => {
    const engine = engineFor(9, 'chegada', { presenter: PRESENTER, humanId: 'p4' });
    engine.arrival();
    const { events } = engine;
    expect(events[0].text).toContain('Os portões do castelo se abrem');
    const scene = host(events);
    expect(events.slice(1, 1 + scene.length)).toEqual(scene);
    expect(scene.some((e) => /vocês são todos iguais/i.test(e.text))).toBe(true);
    expect(scene.some((e) => e.text.includes('mesa redonda') && e.text.includes('Traidores'))).toBe(true);
    expect(scene.some((e) => e.text.includes('R$ 100.000'))).toBe(true);
    // Chama o jogador de lado; quem se adianta é o mais sociável, e quem se esconde, o menos.
    const named = scene.filter((e) => e.playerIds.length);
    expect(named[0].playerIds).toEqual(['p4']);
    expect(named[1].playerIds).toEqual(['p8', 'p0']);
  });

  it('sem apresentador(a), a chegada é a de sempre', () => {
    const engine = engineFor(9, 'chegada');
    engine.arrival();
    expect(host(engine.events)).toEqual([]);
  });
});

describe('a escolha dos Traidores com apresentador(a)', () => {
  const taps = (events: readonly NarratedEvent[]) => events.filter((e) => e.text.startsWith('Um toque no ombro'));

  it('quem assiste vê cada toque, entre as vendas e a hora de tirá-las', () => {
    const engine = engineFor(20, 'escolha', { presenter: PRESENTER });
    const traitorIds = engine.selectTraitors();
    expect(traitorIds).toHaveLength(3);
    const { events } = engine;
    expect(events.map((e) => e.text).join()).not.toContain('À meia-noite');
    const on = events.findIndex((e) => blindfoldCue(e.text) === 'ON');
    const off = events.findIndex((e) => blindfoldCue(e.text) === 'OFF');
    const at = taps(events).map((e) => events.indexOf(e));
    expect(on).toBeGreaterThan(0);
    expect(at.every((i) => i > on && i < off)).toBe(true);
    expect(taps(events).map((e) => e.playerIds[0]).sort()).toEqual([...traitorIds].sort());
    expect(events.some((e) => e.isPrivate)).toBe(false);
    // Um toque depois de cada volta: nunca dois seguidos.
    expect(at.some((i) => at.includes(i + 1))).toBe(false);
    expect(events.at(-1)!.text).toContain('se reconhecem sob os capuzes');
  });

  it('o jogador só sabe do próprio ombro: Fiel, os passos seguem; Traidor(a), a mão chega', () => {
    const scene = (role: HumanRole) => {
      const engine = engineFor(20, 'ombro', { presenter: PRESENTER, humanId: 'p7' });
      const traitorIds = engine.selectTraitors(role);
      return { traitorIds, seen: felt(engine.events, 'p7') };
    };
    const faithful = scene(HumanRole.FAITHFUL);
    expect(faithful.traitorIds).not.toContain('p7');
    expect(taps(faithful.seen)).toEqual([]);
    expect(faithful.seen.filter((e) => e.isPrivate)).toHaveLength(3);

    const traitor = scene(HumanRole.TRAITOR);
    expect(traitor.traitorIds).toContain('p7');
    expect(taps(traitor.seen).map((e) => e.playerIds)).toEqual([['p7']]);
    const privately = traitor.seen.filter((e) => e.isPrivate);
    expect(privately.map((e) => e.kind)).toEqual(['HOST', 'HOST', 'SECRET']);
  });

  it('sem apresentador(a), a cena curta de sempre: os Traidores veem os toques', () => {
    const engine = engineFor(20, 'ombro', { humanId: 'p7' });
    engine.selectTraitors(HumanRole.TRAITOR);
    expect(engine.events[0].text).toContain('À meia-noite');
    expect(taps(engine.events)).toHaveLength(3);
    expect(engine.events.some((e) => e.isPrivate)).toBe(false);
  });
});

describe('o papel de quem joga', () => {
  const RUNS = 1200;
  /** Em quantos sorteios o jogador saiu Traidor(a), numa mesa de 14 com dois Traidores. */
  function timesTraitor(role?: HumanRole): number {
    let times = 0;
    for (let i = 0; i < RUNS; i++) {
      const traitorIds = engineFor(14, `papel-${i}`, { humanId: 'p3' }).selectTraitors(role);
      expect(traitorIds).toHaveLength(2);
      expect(new Set(traitorIds).size).toBe(2);
      if (traitorIds.includes('p3')) times++;
    }
    return times;
  }

  it('escolhido, vale sempre; sorteado, a chance é a de qualquer cadeira (2 em 14)', () => {
    expect(timesTraitor(HumanRole.TRAITOR)).toBe(RUNS);
    expect(timesTraitor(HumanRole.FAITHFUL)).toBe(0);
    const share = timesTraitor() / RUNS;
    expect(share).toBeGreaterThan(2 / 14 - 0.035);
    expect(share).toBeLessThan(2 / 14 + 0.035);
  });

  it('no menor elenco possível também funciona', () => {
    for (const role of [HumanRole.TRAITOR, HumanRole.FAITHFUL]) {
      const [only, ...rest] = engineFor(3, role, { humanId: 'p1', presenter: PRESENTER }).selectTraitors(role);
      expect(rest).toEqual([]);
      expect(only === 'p1').toBe(role === HumanRole.TRAITOR);
    }
  });
});

describe('depois da abertura, uma fala por momento', () => {
  const morning = (extra: Partial<EngineOptions>, news: Parameters<SimulationEngine['breakfast']>[0], final = false) => {
    const engine = engineFor(9, 'manha', { presenter: PRESENTER, day: 4, ...extra }, 2);
    engine.breakfast(news, { final });
    return host(engine.events).map((e) => ({ moment: momentOfLine(e.text), playerIds: e.playerIds }));
  };

  it('o café comenta a notícia da manhã', () => {
    expect(morning({}, { murderedId: 'p8' })).toEqual([{ moment: 'MURDER', playerIds: ['p8'] }]);
    expect(morning({}, {})).toEqual([{ moment: 'NO_MURDER', playerIds: [] }]);
    expect(morning({}, { savedId: 'p5' })).toEqual([{ moment: 'NO_MURDER', playerIds: [] }]);
    expect(morning({ flags: { coffins: { day: 3, playerIds: ['p6', 'p7', 'p8'], victimId: 'p8' } } }, { murderedId: 'p8' })).toEqual([{ moment: 'COFFINS', playerIds: ['p8'] }]);
    expect(morning({ flags: { dinner: { day: 3, victimId: 'p5', poisonerId: 'p0', gifts: [] } as never } }, {})).toEqual([{ moment: 'POISON', playerIds: [] }]);
    // No último dia, a fala é a do anúncio da reta final.
    expect(morning({}, { murderedId: 'p8' }, true)).toEqual([{ moment: 'FINAL_DAY', playerIds: [] }]);
  });

  it('a final tem uma fala por etapa, e a última é de quem venceu', () => {
    for (let i = 0; i < 12; i++) {
      const engine = engineFor(5, `final-${i}`, { presenter: PRESENTER, day: 9 }, 2);
      engine.endgame();
      const spoken = host(engine.events).map((e) => momentOfLine(e.text));
      expect(spoken[0]).toBe('LAST_TABLE');
      expect(spoken.filter((m) => m === 'VERDICT')).toHaveLength(1);
      const won = story(engine.events).at(-1)!.text.startsWith('Só Fiéis') ? 'FAITHFUL_WIN' : 'TRAITORS_WIN';
      expect(spoken.slice(-2)).toEqual(['VERDICT', won]);
      expect(spoken.slice(1, -2).every((m) => m === 'FIRE')).toBe(true);
      expect(engine.events.at(-1)!.kind).toBe('HOST');
    }
  });
});
