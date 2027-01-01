import { describe, expect, it } from 'vitest';
import { RIVALRY_MOVES, RIVALRY_PLAYS, rivalryPlaysLeft, rivalryTargets, type RivalryMove } from '../src/index';

describe('falas do jogador na Rivalidade Mortal', () => {
  it('cada fala gasta uma das que ele tem, e o silêncio encerra o embate', () => {
    expect(rivalryPlaysLeft([])).toBe(RIVALRY_PLAYS);
    expect(rivalryPlaysLeft(['DEFEND'])).toBe(RIVALRY_PLAYS - 1);
    expect(rivalryPlaysLeft(['SILENCE'])).toBe(0);
    expect(rivalryPlaysLeft(['DEFEND', 'SWAP'])).toBe(0);
    expect(rivalryPlaysLeft(['DEFEND', 'SWAP', 'CALM'])).toBe(0);
  });

  it('cada fala mira num dos dois nomes, e ninguém vota nem vira a mesa contra si mesmo', () => {
    const targets = (me: string) => Object.fromEntries(RIVALRY_MOVES.map((move) => [move, rivalryTargets(move, ['a', 'b'], me)])) as Record<RivalryMove, string[]>;
    expect(targets('eu')).toEqual({ DECLARE: ['a', 'b'], DEFEND: ['a', 'b'], PRESSURE: ['a', 'b'], SWAP: ['a', 'b'], CALM: [], SILENCE: [] });
    // Com o próprio nome no embate, a defesa é a sua.
    expect(targets('a')).toEqual({ DECLARE: ['b'], DEFEND: ['a'], PRESSURE: ['b'], SWAP: ['a', 'b'], CALM: [], SILENCE: [] });
  });
});
