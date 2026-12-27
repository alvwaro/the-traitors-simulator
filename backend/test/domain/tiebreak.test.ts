import { persistentTie, revoteProblem, revoteVoters, tally } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { PlayerRole, SimulationEventKind } from '../../src/domain/enums';
import { revoteRound, SimVote } from '../../src/domain/simulation/decisions';
import { NarratedEvent } from '../../src/domain/simulation/narration';
import { fillMissingRelationships, RelationshipMatrix } from '../../src/domain/simulation/RelationshipMatrix';
import { seededRng } from '../../src/domain/simulation/random';
import { SimulationEngine, SimulationFlags } from '../../src/domain/simulation/SimulationEngine';
import { SimPlayer, traitsOf } from '../../src/domain/simulation/traits';

/** Elenco de teste: os primeiros `traitors` são Traidores. */
function cast(size: number, traitors = 1): SimPlayer[] {
  return Array.from({ length: size }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    role: i < traitors ? PlayerRole.TRAITOR : PlayerRole.FAITHFUL,
    behaviorIds: [],
    traits: traitsOf([]),
  }));
}

function matrixFor(players: SimPlayer[], seed: string, chaos = 0): RelationshipMatrix {
  const matrix = new RelationshipMatrix();
  fillMissingRelationships(matrix, players, seededRng(seed), chaos);
  return matrix;
}

function engineFor(players: SimPlayer[], seed: string, extra: { flags?: SimulationFlags; humanId?: string } = {}): SimulationEngine {
  return new SimulationEngine({
    rng: seededRng(seed),
    matrix: matrixFor(players, `m:${seed}`, 0.8),
    everyone: players,
    activeIds: players.map((p) => p.id),
    phrases: [],
    money: (n) => `$${n}`,
    day: 4,
    chaos: 0.9,
    ...extra,
  });
}

const vote = (voterId: string, targetId: string, round = 1): SimVote => ({ voterId, targetId, round });
const startsWith = (events: NarratedEvent[], text: string) => events.filter((e) => e.text.startsWith(text));

describe('revotação e Baús do Acaso na simulação', () => {
  it('na revotação só votam os que não empataram, e só nos empatados; empatou de novo, os baús decidem', () => {
    const players = cast(6);
    const matrix = matrixFor(players, 'revotação');
    // p1 e p0 empatam com 2 votos; p2, p3, p4 e p5 votam na revotação
    const first = [vote('p0', 'p1'), vote('p1', 'p0'), vote('p2', 'p0'), vote('p3', 'p1'), vote('p4', 'p5'), vote('p5', 'p4')];
    let chests = 0;
    let decided = 0;
    for (let seed = 0; seed < 80; seed++) {
      const result = revoteRound(seededRng(`r${seed}`), matrix, players, first, ['p1', 'p0'], 0.6);
      const revote = result.votes.filter((v) => v.round === 2);
      expect(revote.map((v) => v.voterId).sort()).toEqual(['p2', 'p3', 'p4', 'p5']);
      expect(revote.every((v) => v.targetId === 'p0' || v.targetId === 'p1')).toBe(true);
      expect(revoteProblem(result.votes)).toBeNull();
      if (result.chests) {
        chests++;
        expect(persistentTie(result.votes, players.map((p) => p.id)).sort()).toEqual(['p0', 'p1']);
        expect(result.chests.map((c) => c.chest)).toEqual([0, 1]);
        expect(result.chests.map((c) => c.playerId).sort()).toEqual(['p0', 'p1']);
        expect(result.chests.filter((c) => c.empty)).toHaveLength(1);
        expect(result.chests.find((c) => c.empty)!.playerId).toBe(result.banishedId);
      } else {
        decided++;
        expect(tally(result.votes, 2).leaders).toEqual([result.banishedId]);
      }
    }
    expect(chests).toBeGreaterThan(0);
    expect(decided).toBeGreaterThan(0);
  });

  it('com todos à mesa empatados, ninguém vota de novo e os baús decidem entre todos', () => {
    const players = cast(3);
    const first = [vote('p0', 'p1'), vote('p1', 'p2'), vote('p2', 'p0')];
    const tied = tally(first, 1).leaders;
    expect(revoteVoters(['p0', 'p1', 'p2'], tied)).toEqual([]);
    const result = revoteRound(seededRng('ciclo'), matrixFor(players, 'ciclo'), players, first, tied);
    expect(result.votes.filter((v) => v.round === 2)).toHaveLength(0);
    expect(result.chests!.map((c) => c.playerId).sort()).toEqual(['p0', 'p1', 'p2']);
    expect(result.chests!.filter((c) => c.empty)).toHaveLength(1);
    expect(result.chests!.find((c) => c.empty)!.playerId).toBe(result.banishedId);
  });

  it('a mesa narra o último apelo, a revotação e a abertura dos baús, e o vazio bane na hora', () => {
    let ties = 0;
    let opened = 0;
    for (let seed = 0; seed < 400 && opened < 4; seed++) {
      const players = cast(5 + (seed % 4), 2);
      const ids = players.map((p) => p.id);
      const engine = engineFor(players, `mesa${seed}`);
      const result = engine.roundTable()!;
      const events = engine.events;
      if (startsWith(events, 'Empate entre').length === 0) continue;
      ties++;
      const tied = tally(result.votes, 1).leaders;
      const voters = revoteVoters(ids, tied);
      expect(revoteProblem(result.votes)).toBeNull();
      // um último apelo por empatado (quando há quem vote na revotação)
      expect(startsWith(events, '{user} faz um último apelo').map((e) => e.playerIds[0]).sort()).toEqual(voters.length ? [...tied].sort() : []);
      expect(result.votes.filter((v) => v.round === 2).map((v) => v.voterId).sort()).toEqual([...voters].sort());
      if (!result.chests) continue;
      opened++;
      const owners = result.chests.map((c) => c.playerId);
      expect(persistentTie(result.votes, ids).sort()).toEqual([...owners].sort());
      expect(result.chests.find((c) => c.empty)!.playerId).toBe(result.banishedId);
      expect(events.some((e) => e.text.includes('Baús do Acaso'))).toBe(true);
      const openings = events.filter((e) => e.text.includes('abre o baú'));
      expect(openings).toHaveLength(owners.length);
      expect(openings.filter((e) => e.kind === SimulationEventKind.SHIELD)).toHaveLength(owners.length - 1);
      expect(events.findIndex((e) => e.text.startsWith('O baú vazio decidiu'))).toBeGreaterThan(events.indexOf(openings.at(-1)!));
    }
    expect(ties).toBeGreaterThanOrEqual(opened);
    expect(opened).toBeGreaterThan(0);
  });

  it('modo Jogador: quem empatou não vota; fora do empate, a revotação espera o voto do jogador', () => {
    let waited = 0;
    let tiedHuman = 0;
    for (let seed = 0; seed < 500 && (waited < 2 || tiedHuman < 2); seed++) {
      const players = cast(6, 2);
      const ids = players.map((p) => p.id);
      const humanId = ids[seed % ids.length];
      const flags: SimulationFlags = {};
      const target = ids.find((id) => id !== humanId)!;
      const engine = engineFor(players, `jogador${seed}`, { flags, humanId });
      const result = engine.roundTable({ voteTargetId: target });
      const tieEvent = startsWith(engine.events, 'Empate entre')[0];
      if (!tieEvent) continue;
      const tied = tieEvent.playerIds;
      const voters = revoteVoters(ids, tied);
      if (tied.includes(humanId)) {
        // empatado: faz o apelo, não vota e a revotação não espera por ele (só os baús, se o empate persistir)
        tiedHuman++;
        expect(flags.pendingRevote).toBeUndefined();
        expect(result === null).toBe(!!flags.pendingChests);
        const votes = result?.votes ?? flags.pendingChests!.votes;
        expect(votes.some((v) => v.round === 2 && v.voterId === humanId)).toBe(false);
        expect(engine.events.some((e) => e.text === '{user} se levanta e faz um último apelo à mesa.' && e.playerIds[0] === humanId)).toBe(voters.length > 0);
      } else {
        // fora do empate: a revotação para e espera o voto dele
        waited++;
        expect(result).toBeNull();
        expect(flags.pendingRevote?.tiedIds).toEqual(tied);
        const resumed = engineFor(players, `jogador${seed}:volta`, { flags, humanId }).roundTable({ voteTargetId: tied[0], chest: 0 });
        if (!resumed) {
          // a revotação empatou de novo com o jogador entre os empatados? não: ele votou, então não empatou
          expect(flags.pendingChests).toBeUndefined();
          continue;
        }
        expect(flags.pendingRevote).toBeUndefined();
        expect(resumed.votes.find((v) => v.round === 2 && v.voterId === humanId)?.targetId).toBe(tied[0]);
        expect(revoteProblem(resumed.votes)).toBeNull();
      }
    }
    expect(waited).toBeGreaterThan(0);
    expect(tiedHuman).toBeGreaterThan(0);
  });
});

/** Força um empate persistente com o jogador entre os empatados: só ele e mais um à mesa recebem votos. */
function humanTieEngine(seed: string, flags: SimulationFlags) {
  const players = cast(4, 1);
  const humanId = 'p3';
  // Com 4 à mesa, p2 e p3 empatam; na revotação votam p0 e p1. Força votos divididos com loucura alta e sementes.
  return { players, humanId, engine: engineFor(players, seed, { flags, humanId }) };
}

describe('Baús do Acaso com o jogador entre os empatados', () => {
  it('a mesa para na vez do jogador; quem vinha antes já escolheu e ele fica com o baú que pediu', () => {
    let paused = 0;
    for (let seed = 0; seed < 600 && paused < 3; seed++) {
      const flags: SimulationFlags = {};
      const { players, humanId, engine } = humanTieEngine(`baus${seed}`, flags);
      const result = engine.roundTable({ voteTargetId: 'p0' });
      if (result || !flags.pendingChests) continue;
      paused++;
      const pending = flags.pendingChests;
      expect(pending.order).toContain(humanId);
      const before = pending.order.slice(0, pending.order.indexOf(humanId));
      expect(pending.picks.map((p) => p.playerId)).toEqual(before);
      expect(engine.events.at(-1)!.text).toBe('Chegou a vez de {user} escolher um baú.');
      // nenhum baú foi aberto ainda
      expect(engine.events.some((e) => e.text.includes('abre o baú'))).toBe(false);

      const free = Array.from({ length: pending.order.length }, (_, i) => i).find((i) => !pending.picks.some((p) => p.chest === i))!;
      const resumed = engineFor(players, `baus${seed}:volta`, { flags, humanId }).roundTable({ chest: free })!;
      expect(flags.pendingChests).toBeUndefined();
      expect(resumed.chests).toHaveLength(pending.order.length);
      expect(resumed.chests!.find((c) => c.playerId === humanId)!.chest).toBe(free);
      expect(resumed.chests!.filter((c) => c.empty)).toHaveLength(1);
      expect(resumed.chests!.find((c) => c.empty)!.playerId).toBe(resumed.banishedId);
      expect(new Set(resumed.chests!.map((c) => c.chest)).size).toBe(pending.order.length);
    }
    expect(paused).toBeGreaterThan(0);
  });

  it('sem o jogador entre os empatados, os baús continuam automáticos', () => {
    for (let seed = 0; seed < 300; seed++) {
      const players = cast(6, 2);
      const flags: SimulationFlags = {};
      const engine = engineFor(players, `auto${seed}`, { flags });
      expect(engine.roundTable()).not.toBeNull();
      expect(flags.pendingChests).toBeUndefined();
    }
  });
});

describe('o Poder do Perdão', () => {
  it('quem tem o poder (simulação) decide antes da revelação; perdoado, ninguém sai e o papel segue em segredo', () => {
    let pardons = 0;
    let declined = 0;
    for (let seed = 0; seed < 200 && (pardons < 2 || declined < 2); seed++) {
      const players = cast(9, 2);
      const flags: SimulationFlags = { pardon: { day: 4, holderId: 'p8' } };
      const engine = engineFor(players, `perdao${seed}`, { flags });
      const result = engine.roundTable()!;
      expect(flags.pardon!.resolved).toBe(true);
      const announced = engine.events.findIndex((e) => e.text.startsWith('Antes da revelação, o Poder do Perdão'));
      if (result.pardonedId) {
        pardons++;
        expect(result.banishedId).toBeNull();
        expect(flags.pardon!.pardonedId).toBe(result.pardonedId);
        expect(announced).toBeGreaterThanOrEqual(0);
        expect(engine.events.some((e) => e.kind === SimulationEventKind.REVEAL && e.text.includes('revelou'))).toBe(false);
        expect(tally(result.votes).leaders).toContain(result.pardonedId);
      } else if (announced >= 0) {
        declined++;
        expect(result.banishedId).not.toBeNull();
        expect(engine.events.findIndex((e) => e.text.includes('foi banido(a)'))).toBeGreaterThan(announced);
      }
    }
    expect(pardons).toBeGreaterThan(0);
    expect(declined).toBeGreaterThan(0);
  });

  it('o poder não vale para quem o tem, só vale no dia da missão e só na mesa comum', () => {
    for (let seed = 0; seed < 60; seed++) {
      const players = cast(9, 2);
      const flags: SimulationFlags = { pardon: { day: 3, holderId: 'p8' } };
      const result = engineFor(players, `ontem${seed}`, { flags }).roundTable()!;
      expect(result.pardonedId).toBeUndefined();
      expect(flags.pardon!.resolved).toBeUndefined();
    }
    for (let seed = 0; seed < 200; seed++) {
      const players = cast(9, 2);
      const engine = engineFor(players, `proprio${seed}`, { flags: {} });
      const probe = engine.roundTable()!;
      // o mais votado tem o poder: ele não vale para si mesmo(a)
      const flags: SimulationFlags = { pardon: { day: 4, holderId: probe.banishedId! } };
      const again = engineFor(players, `proprio${seed}`, { flags }).roundTable()!;
      if (again.banishedId !== probe.banishedId) continue;
      expect(again.pardonedId).toBeUndefined();
      expect(flags.pardon!.resolved).toBe(true);
      return;
    }
  });

  it('com o jogador no poder, a mesa espera a decisão dele', () => {
    for (let seed = 0; seed < 100; seed++) {
      const players = cast(9, 2);
      const humanId = 'p8';
      const flags: SimulationFlags = { pardon: { day: 4, holderId: humanId } };
      const engine = engineFor(players, `meu${seed}`, { flags, humanId });
      const result = engine.roundTable({ voteTargetId: 'p0' });
      if (!flags.pendingPardon) continue;
      expect(result).toBeNull();
      const target = flags.pendingPardon.targetId;
      expect(target).not.toBe(humanId);
      const resumed = engineFor(players, `meu${seed}:volta`, { flags, humanId }).roundTable({ pardon: true })!;
      expect(flags.pendingPardon).toBeUndefined();
      expect(resumed).toMatchObject({ banishedId: null, pardonedId: target });
      return;
    }
    throw new Error('o jogador nunca teve o perdão nas mãos');
  });
});
