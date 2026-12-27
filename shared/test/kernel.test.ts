import { describe, expect, it } from 'vitest';
import {
  CHEST_COLORS,
  chestColor,
  chestProblem,
  countryOfSeason,
  enumOf,
  GamePhase,
  isBehaviorEffectKey,
  leadersOf,
  lastRound,
  openChests,
  persistentTie,
  phraseProblem,
  pickOne,
  revoteProblem,
  revoteVoters,
  seededRng,
  shuffle,
  tally,
  tiedIn,
  userSlots,
  userTokens,
  USERNAME_PATTERN,
} from '../src';

describe('enums', () => {
  it('usa o próprio nome como valor e não deixa alterar', () => {
    const Color = enumOf('RED', 'BLUE');
    expect(Color).toEqual({ RED: 'RED', BLUE: 'BLUE' });
    expect(Object.isFrozen(Color)).toBe(true);
    expect(GamePhase.ROUND_TABLE).toBe('ROUND_TABLE');
  });

  it('acha a versão do programa pelas missões e, nas misturadas, pela moeda', () => {
    expect(countryOfSeason('US_S4', 'GBP')).toBe('US');
    expect(countryOfSeason('UK_S2', 'BRL')).toBe('UK');
    expect(countryOfSeason('MIX', 'GBP')).toBe('UK');
    expect(countryOfSeason('MIX', 'USD')).toBe('US');
  });
});

describe('sorteio', () => {
  it('repete a mesma sequência para a mesma semente', () => {
    const a = seededRng('temporada:1:MISSION');
    const b = seededRng('temporada:1:MISSION');
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(seededRng('outra')()).not.toBe(first[0]);
  });

  it('mantém a sequência já usada pelas temporadas gravadas', () => {
    // Valores do gerador anterior (soma com "| 0"): as sementes antigas continuam produzindo o mesmo jogo.
    const rng = seededRng('abc');
    expect([rng(), rng(), rng()]).toEqual([0.8397557286079973, 0.370647334959358, 0.20023633493110538]);
  });

  it('embaralha sem perder itens e escolhe um da lista', () => {
    const rng = seededRng('embaralhar');
    const items = [1, 2, 3, 4, 5];
    expect(shuffle(rng, items).sort((x, y) => x - y)).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
    expect(items).toContain(pickOne(rng, items));
    expect(pickOne(rng, [])).toBeUndefined();
  });
});

describe('apuração de votos', () => {
  const votes = [
    { voterId: 'a', targetId: 'x', round: 1 },
    { voterId: 'b', targetId: 'y', round: 1 },
    { voterId: 'c', targetId: 'x', round: 1 },
    { voterId: 'a', targetId: 'y', round: 2 },
    { voterId: 'c', targetId: 'x', round: 2 },
  ];

  it('apura a última rodada por padrão e aponta o empate', () => {
    expect(lastRound(votes)).toBe(2);
    expect(tally(votes)).toEqual({ round: 2, counts: [['y', 1], ['x', 1]], leaders: ['y', 'x'] });
    expect(tally(votes, 1)).toEqual({ round: 1, counts: [['x', 2], ['y', 1]], leaders: ['x'] });
  });

  it('não tem mais votado sem votos', () => {
    expect(lastRound([])).toBe(1);
    expect(tally([]).leaders).toEqual([]);
    expect(leadersOf(new Map())).toEqual([]);
  });
});

describe('revotação de um empate', () => {
  // a e b empatam com 2 votos cada; c, d e e votam
  const firstRound = [
    { voterId: 'a', targetId: 'b', round: 1 },
    { voterId: 'b', targetId: 'a', round: 1 },
    { voterId: 'c', targetId: 'a', round: 1 },
    { voterId: 'd', targetId: 'b', round: 1 },
    { voterId: 'e', targetId: 'c', round: 1 },
  ];
  const seated = ['a', 'b', 'c', 'd', 'e'];

  it('só quem não empatou vota, e só nos empatados', () => {
    expect(tiedIn(firstRound, 1)).toEqual(['b', 'a']);
    expect(revoteVoters(seated, ['a', 'b'])).toEqual(['c', 'd', 'e']);
    const revote = [...firstRound, { voterId: 'c', targetId: 'a', round: 2 }, { voterId: 'd', targetId: 'b', round: 2 }];
    expect(revoteProblem(revote)).toBeNull();
    expect(revoteProblem([...firstRound, { voterId: 'a', targetId: 'b', round: 2 }])).toEqual({ kind: 'TIED_VOTER', round: 2, voterId: 'a' });
    expect(revoteProblem([...firstRound, { voterId: 'e', targetId: 'c', round: 2 }])).toEqual({ kind: 'UNTIED_TARGET', round: 2, targetId: 'c', tiedIds: ['b', 'a'] });
  });

  it('não existe revotação sem empate na rodada anterior', () => {
    const clear = [{ voterId: 'a', targetId: 'b', round: 1 }, { voterId: 'c', targetId: 'b', round: 1 }];
    expect(tiedIn(clear, 1)).toEqual([]);
    expect(revoteProblem([...clear, { voterId: 'c', targetId: 'b', round: 2 }])).toEqual({ kind: 'NO_TIE', round: 2 });
    expect(revoteProblem([...firstRound, { voterId: 'c', targetId: 'a', round: 3 }])).toEqual({ kind: 'NO_TIE', round: 3 });
  });

  it('o empate persiste depois da revotação, ou de cara quando todos à mesa empatam', () => {
    // só a primeira rodada: ainda cabe a revotação
    expect(persistentTie(firstRound, seated)).toEqual([]);
    const stillTied = [...firstRound, { voterId: 'c', targetId: 'a', round: 2 }, { voterId: 'd', targetId: 'b', round: 2 }];
    expect(persistentTie(stillTied, seated)).toEqual(['a', 'b']);
    const decided = [...stillTied, { voterId: 'e', targetId: 'b', round: 2 }];
    expect(persistentTie(decided, seated)).toEqual([]);
    // três jogadores, cada um votou em outro: não sobra ninguém para votar na revotação
    const cycle = [{ voterId: 'a', targetId: 'b', round: 1 }, { voterId: 'b', targetId: 'c', round: 1 }, { voterId: 'c', targetId: 'a', round: 1 }];
    expect(persistentTie(cycle, ['a', 'b', 'c'])).toEqual(['b', 'c', 'a']);
    expect(persistentTie([], seated)).toEqual([]);
  });
});

describe('Baús do Acaso', () => {
  it('as cores seguem a ordem pedida e continuam distintas depois do grafite', () => {
    expect(CHEST_COLORS.map((c) => c.name)).toEqual(['cinza-azulado', 'vinho', 'dourado', 'esmeralda', 'ametista', 'grafite']);
    expect(chestColor(0)).toBe(CHEST_COLORS[0]);
    const many = Array.from({ length: 40 }, (_, i) => chestColor(i));
    expect(new Set(many.map((c) => c.hex)).size).toBe(40);
    expect(new Set(many.map((c) => c.name)).size).toBe(40);
    expect(many.every((c) => /^#[0-9a-f]{6}$/.test(c.hex))).toBe(true);
    expect(chestColor(6).name).toBe('azul-noite');
    expect(chestColor(20).name).toBe('nº 21');
  });

  it('um baú por jogador e exatamente um vazio, com a mesma chance para cada baú', () => {
    const rng = seededRng('baús');
    const counts = [0, 0, 0];
    const runs = 6000;
    for (let i = 0; i < runs; i++) {
      const chests = openChests(rng, ['x', 'y', 'z']);
      expect(chests.map((c) => [c.chest, c.playerId])).toEqual([[0, 'x'], [1, 'y'], [2, 'z']]);
      expect(chests.filter((c) => c.empty)).toHaveLength(1);
      counts[chests.findIndex((c) => c.empty)]++;
    }
    for (const n of counts) expect(Math.abs(n / runs - 1 / 3)).toBeLessThan(0.03);
    expect(openChests(() => 0.99, ['x', 'y'])).toEqual([
      { chest: 0, playerId: 'x', empty: false },
      { chest: 1, playerId: 'y', empty: true },
    ]);
  });

  it('confere o resultado dos baús contra o empate', () => {
    const ok = [
      { chest: 0, playerId: 'a', empty: false },
      { chest: 1, playerId: 'b', empty: true },
    ];
    expect(chestProblem(ok, ['a', 'b'])).toBeNull();
    expect(chestProblem(ok.slice(0, 1), ['a', 'b'])).toMatch(/um baú para cada/);
    expect(chestProblem([ok[0], { ...ok[1], playerId: 'c' }], ['a', 'b'])).toMatch(/só os empatados/);
    expect(chestProblem([ok[0], { ...ok[1], playerId: 'a' }], ['a', 'b'])).toMatch(/só os empatados/);
    expect(chestProblem([ok[0], { ...ok[1], chest: 0 }], ['a', 'b'])).toMatch(/único jogador/);
    expect(chestProblem([ok[0], { ...ok[1], chest: 5 }], ['a', 'b'])).toMatch(/ordem das cores/);
    expect(chestProblem([ok[0], { ...ok[1], empty: false }], ['a', 'b'])).toMatch(/Exatamente um/);
    expect(chestProblem([{ ...ok[0], empty: true }, ok[1]], ['a', 'b'])).toMatch(/Exatamente um/);
  });
});

describe('frases', () => {
  it('lista os marcadores e as vagas na ordem de aparição', () => {
    const text = '{user1} viu {user} com {user1} e {victim}';
    expect(userTokens(text).map((m) => [m[0], m.index])).toEqual([['{user1}', 0], ['{user}', 12], ['{user1}', 23]]);
    expect(userSlots(text)).toEqual(['{user1}', '{user}']);
  });

  it('explica o que está errado na frase', () => {
    expect(phraseProblem('{user} chegou')).toBeNull();
    expect(phraseProblem('x'.repeat(401))).toMatch(/400 caracteres/);
    expect(phraseProblem('{user} e {amigo}')).toMatch(/Marcador inválido: \{amigo\}/);
    expect(phraseProblem('{user sem fechar')).toMatch(/Marcador inválido/);
    expect(phraseProblem('ninguém aqui')).toMatch(/pelo menos um \{user\}/);
  });
});

describe('regras de conta e comportamentos', () => {
  it('valida o nome de usuário e as chaves de efeito', () => {
    expect(USERNAME_PATTERN.test('ana.maria_1')).toBe(true);
    expect(USERNAME_PATTERN.test('ab')).toBe(false);
    expect(USERNAME_PATTERN.test('com espaço')).toBe(false);
    expect(isBehaviorEffectKey('loyalty')).toBe(true);
    expect(isBehaviorEffectKey('toString')).toBe(false);
  });
});
