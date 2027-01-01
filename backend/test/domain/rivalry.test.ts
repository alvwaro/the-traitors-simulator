import { rivalryTargets, userSlots, type RivalryMove } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { PhrasePhase, PlayerRole, SimulationEventKind } from '../../src/domain/enums';
import { AllianceBook } from '../../src/domain/simulation/alliances';
import { fits } from '../../src/domain/simulation/dialogue/lines';
import * as banks from '../../src/domain/simulation/dialogue/rivalry';
import { HumanMemory } from '../../src/domain/simulation/humanActions';
import { NarratedEvent } from '../../src/domain/simulation/narration';
import { fillMissingRelationships, RelationshipMatrix } from '../../src/domain/simulation/RelationshipMatrix';
import { seededRng } from '../../src/domain/simulation/random';
import { ClashScene, endRivalry, pickRivals, playRivalry, Rivalry, settleDeclaration, startRivalry } from '../../src/domain/simulation/rivalry';
import { SimulationEngine, SimulationFlags } from '../../src/domain/simulation/SimulationEngine';
import { SimPlayer, traitsOf } from '../../src/domain/simulation/traits';

const { RIVALRY, CLASH, VOTE, NARRATION, BETRAYAL } = SimulationEventKind;
const ME = 'p0';

/** Elenco de teste: o jogador (p0) é Fiel; os `traitors` seguintes são Traidores. */
function cast(size: number, traitors = 2): SimPlayer[] {
  const tags = [{}, { aggression: 40, volatility: 35 }, { influence: 40 }, { paranoia: 45 }, { deception: 35 }];
  return Array.from({ length: size }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    role: i > 0 && i <= traitors ? PlayerRole.TRAITOR : PlayerRole.FAITHFUL,
    behaviorIds: [],
    traits: traitsOf([tags[i % tags.length]]),
  }));
}

/** Um castelo no meio do jogo. `trust`: o quanto todos confiam no jogador. */
function castle(seed: string, size = 12, trust = 50) {
  const players = cast(size);
  const matrix = new RelationshipMatrix();
  fillMissingRelationships(matrix, players, seededRng(seed), 0.2);
  for (const p of players) if (p.id !== ME) matrix.set(p.id, ME, { trust });
  return { players, matrix };
}

function engineOn({ players, matrix }: ReturnType<typeof castle>, seed: string, flags: SimulationFlags, extra: { humanId?: string; chance?: number; day?: number } = {}): SimulationEngine {
  return new SimulationEngine({
    rng: seededRng(seed),
    matrix,
    everyone: players,
    activeIds: players.map((p) => p.id),
    phrases: [],
    money: String,
    day: extra.day ?? 4,
    flags,
    humanId: extra.humanId,
    dynamics: { RIVALRY: { chance: extra.chance ?? 100 } },
  });
}

const kinds = (events: readonly NarratedEvent[]) => events.map((e) => e.kind);

describe('falas do embate', () => {
  it('cabem numa mesa redonda e só citam quem está na cena', () => {
    for (const [name, bank] of Object.entries(banks)) {
      expect(new Set(bank).size, name).toBe(bank.length);
      for (const line of bank) {
        expect([name, line, fits(line, 'TABLE')]).toEqual([name, line, true]);
        // Aspas e chaves fechadas, e sem pular ninguém: quem fala de {user2} tem três pessoas na cena.
        expect([name, line, (line.match(/"/g) ?? []).length % 2]).toEqual([name, line, 0]);
        for (const slot of userSlots(line)) expect(['{user}', '{user1}', '{user2}']).toContain(slot);
      }
    }
    // Só estas têm uma terceira pessoa.
    const three = Object.entries(banks).filter(([, bank]) => bank.some((l) => l.includes('{user2}'))).map(([name]) => name);
    expect(three.sort()).toEqual(['PLEDGE_RELEASED', 'SAY_DEFEND_NAME', 'SAY_SWAP']);
  });

  it('os dois nomes aparecem em todo anúncio, e nenhuma fala conta quem vota em quem', () => {
    for (const line of [...banks.RIVALRY_CALL, ...banks.RIVALRY_SWITCH]) {
      expect(line).toContain('{user}');
      expect(line).toContain('{user1}');
    }
    for (const line of [...banks.EFFECT_TURNED, ...banks.EFFECT_SOME, ...banks.EFFECT_HEARD, ...banks.EFFECT_WORSE]) expect(line).not.toContain('{user1}');
  });
});

describe('os dois nomes da noite', () => {
  const sceneOf = (seed: string, extra: Partial<ClashScene> = {}): ClashScene => ({ rng: seededRng(seed), ...castle(seed), day: 4, store: {}, stances: {}, ...extra });

  it('nunca são dois aliados nem dois Traidores, e o jogador nunca puxa a briga', () => {
    let withMe = 0;
    for (let i = 0; i < 300; i++) {
      const { players, matrix } = castle(`c${i}`);
      matrix.setAllied('p3', 'p4', true);
      const pair = pickRivals({ ...sceneOf(`c${i}`), players, matrix, humanId: ME })!.map((p) => p.id);
      expect(pair).not.toEqual(expect.arrayContaining(['p3', 'p4']));
      expect(pair).not.toEqual(expect.arrayContaining(['p1', 'p2']));
      expect(pair[0]).not.toBe(ME);
      if (pair[1] === ME) withMe++;
    }
    expect(withMe).toBeGreaterThan(0);
  });

  it('quem jurou alguém, acusou em voz alta ou é odiado tem mais chance de estar no embate', () => {
    const times = (extra: (seed: string) => Partial<ClashScene>) => {
      let count = 0;
      for (let i = 0; i < 200; i++) {
        const ids = pickRivals(sceneOf(`q${i}`, extra(`q${i}`)))!.map((p) => p.id);
        if (ids.includes('p5') && ids.includes('p8')) count++;
      }
      return count;
    };
    const normal = times(() => ({}));
    expect(times(() => ({ store: { feuds: [{ aId: 'p5', bId: 'p8', day: 2 }] } }))).toBeGreaterThan(normal);
    expect(times(() => ({ stances: { p5: { p8: 40 } } }))).toBeGreaterThan(normal);
    expect(
      times((seed) => {
        const { players, matrix } = castle(seed);
        matrix.set('p5', 'p8', { hatred: 95, trust: 5 });
        return { players, matrix };
      }),
    ).toBeGreaterThan(normal + 20);
  });

  it('sem ninguém que possa brigar, não há embate', () => {
    const players = cast(3, 2).slice(1);
    const store: SimulationFlags = {};
    expect(startRivalry({ ...sceneOf('so-traidores'), players, store })).toEqual([]);
    expect(store.rivalry).toBeUndefined();
  });

  it('o bate-boca termina com os dois nomes ditos em voz alta; se sobrar para o jogador, a resposta é dele', () => {
    for (let i = 0; i < 60; i++) {
      const store: SimulationFlags = {};
      const events = startRivalry(sceneOf(`b${i}`, { store, humanId: ME }));
      expect(kinds(events)).toEqual([CLASH, CLASH, RIVALRY]);
      const [attack, reply, call] = events;
      const { ids } = store.rivalry!;
      expect(call.playerIds).toEqual(ids);
      expect(attack.playerIds[0]).toBe(ids[0]);
      if (ids[1] === ME) expect(banks.CLASH_STARE).toContain(reply.text);
      else expect(reply.playerIds[0]).toBe(ids[1]);
    }
  });

  it('o voto combinado sobre outra pessoa perde a validade, e quem combinou avisa o jogador a sós', () => {
    const human: HumanMemory = {
      votePledge: { day: 4, leaderId: 'p6', targetId: 'p7' },
      invites: [{ kind: 'VOTE', fromId: 'p9', groupId: null, memberIds: ['p9'], targetId: 'p7', day: 4, phase: 'ROUND_TABLE' }],
    };
    const store: SimulationFlags = { human, feuds: [{ aId: 'p5', bId: 'p8', day: 2 }] };
    const { players, matrix } = castle('combinado');
    matrix.set('p5', 'p8', { hatred: 100, trust: 0 });
    matrix.set('p8', 'p5', { hatred: 100, trust: 0 });
    const events = startRivalry({ ...sceneOf('combinado'), players, matrix, store, humanId: ME });
    expect([...store.rivalry!.ids].sort()).toEqual(['p5', 'p8']);
    expect(human.votePledge).toBeUndefined();
    expect(human.invites).toEqual([]);
    expect(events.at(-1)).toMatchObject({ kind: CLASH, isPrivate: true, playerIds: ['p6', ME, 'p7'] });

    // Um combinado sobre um dos dois nomes continua de pé.
    const kept: HumanMemory = { votePledge: { day: 4, leaderId: 'p6', targetId: 'p8' } };
    startRivalry({ ...sceneOf('combinado'), players, matrix, store: { ...store, human: kept }, humanId: ME });
    expect(kept.votePledge).toBeDefined();
  });
});

describe('a mesa entre dois nomes, para quem assiste', () => {
  it('todos os votos caem nos dois, os rivais votam um no outro e ninguém entrega a votação antes da hora', () => {
    for (let i = 0; i < 60; i++) {
      const flags: SimulationFlags = {};
      const engine = engineOn(castle(`a${i}`), `a${i}`, flags);
      const result = engine.roundTable()!;
      const ids = flags.rivalry!.ids;
      const first = result.votes.filter((v) => v.round === 1);
      expect(first).toHaveLength(12);
      expect(first.every((v) => ids.includes(v.targetId))).toBe(true);
      for (const [a, b] of [ids, [...ids].reverse()]) expect(first.find((v) => v.voterId === a)!.targetId).toBe(b);
      expect(ids).toContain(result.banishedId);

      const at = (test: (e: NarratedEvent) => boolean) => engine.events.findIndex(test);
      const call = at((e) => e.kind === RIVALRY);
      const voting = at((e) => e.text.startsWith('Hora de votar'));
      expect(kinds(engine.events).filter((k) => k === RIVALRY)).toHaveLength(1);
      expect(call).toBeLessThan(voting);
      // Entre os dois nomes e os quadros, ninguém combina nada.
      expect(engine.events.slice(call + 1, voting)).toEqual([]);
      expect(flags.rivalry!.voted).toBe(true);
    }
  });

  it('a chance é a da temporada; sem a dinâmica ou com menos de cinco à mesa, não acontece', () => {
    const count = (chance: number, size = 12) => {
      let happened = 0;
      for (let i = 0; i < 200; i++) {
        const flags: SimulationFlags = {};
        engineOn(castle(`s${i}`, size), `s${i}`, flags, { chance }).roundTable();
        if (flags.rivalry) happened++;
      }
      return happened;
    };
    expect(count(0)).toBe(0);
    const half = count(50);
    expect(half).toBeGreaterThan(70);
    expect(half).toBeLessThan(130);
    expect(count(100, 4)).toBe(0);
    expect(count(100, 5)).toBe(200);
  });

  it('empatou entre os dois: a revotação também fica neles e pode desempatar', () => {
    let ties = 0;
    let settled = 0;
    for (let i = 0; i < 200; i++) {
      const flags: SimulationFlags = {};
      const result = engineOn(castle(`e${i}`, 10), `e${i}`, flags).roundTable()!;
      const revote = result.votes.filter((v) => v.round === 2);
      if (!revote.length) continue;
      ties++;
      expect(revote.every((v) => flags.rivalry!.ids.includes(v.targetId))).toBe(true);
      if (!result.chests) settled++;
    }
    expect(ties).toBeGreaterThan(5);
    expect(settled).toBeGreaterThan(0);
  });

  it('depois da revelação, o embate cobra a conta de quem ficou', () => {
    const endings = { right: 0, wrong: 0 };
    for (let i = 0; i < 80; i++) {
      const flags: SimulationFlags = {};
      const board = castle(`f${i}`);
      const engine = engineOn(board, `f${i}`, flags);
      const { banishedId } = engine.roundTable()!;
      const traitor = board.players.find((p) => p.id === banishedId)!.role === PlayerRole.TRAITOR;
      const bank = traitor ? banks.DUEL_RIGHT : banks.DUEL_WRONG;
      const ending = engine.events.filter((e) => e.kind === NARRATION && bank.includes(e.text));
      expect(ending).toHaveLength(1);
      expect([...ending[0].playerIds].sort()).toEqual([...flags.rivalry!.ids].sort());
      endings[traitor ? 'right' : 'wrong']++;
    }
    expect(endings.right).toBeGreaterThan(0);
    expect(endings.wrong).toBeGreaterThan(0);
    // Na reta final o papel fica em segredo: a mesa não fica sabendo quem tinha razão.
    const flags: SimulationFlags = {};
    const engine = engineOn(castle('fim', 5), 'fim', flags);
    engine.roundTable();
    expect(flags.hiddenRoles).toHaveLength(1);
    expect(engine.events.some((e) => [...banks.DUEL_RIGHT, ...banks.DUEL_WRONG].includes(e.text))).toBe(false);
  });

  it('o perdão deixa os dois no castelo, e a briga vira inimizade', () => {
    const { players, matrix } = castle('perdao');
    const store: SimulationFlags = { rivalry: { day: 4, ids: ['p5', 'p8'], stances: {}, sway: {}, used: [] }, feuds: [{ aId: 'p5', bId: 'p8', day: 2 }] };
    const ending = { rng: seededRng('perdao'), matrix, active: players, store, humanId: ME, revealed: null, pardoned: true };
    expect(banks.DUEL_UNFINISHED).toContain(endRivalry(ending)[0].text);
    expect(store.feuds).toEqual([{ aId: 'p5', bId: 'p8', day: 2 }, { aId: 'p8', bId: 'p5', day: 4 }]);
    // O jogador não jura ninguém sem dizer.
    const mine: SimulationFlags = { rivalry: { day: 4, ids: ['p5', ME], stances: {}, sway: {}, used: [] } };
    endRivalry({ ...ending, store: mine });
    expect(mine.feuds).toEqual([{ aId: 'p5', bId: ME, day: 4 }]);
  });
});

/** Uma mesa aberta com o jogador nela, no ponto em que a palavra é dele. */
function openTable(seed: string, { size = 12, trust = 50 } = {}) {
  const board = castle(seed, size, trust);
  const flags: SimulationFlags = { human: {} };
  const engine = engineOn(board, seed, flags, { humanId: ME });
  engine.openTable();
  const { players, matrix } = board;
  const rivalry = flags.rivalry!;
  const say = (move: RivalryMove, targetId?: string, swapId?: string, chaos = 0) =>
    playRivalry({
      rng: seededRng(`${seed}:${move}`),
      matrix,
      alliances: new AllianceBook(matrix, flags, players.map((p) => p.id)),
      store: flags as SimulationFlags & { rivalry: Rivalry; human: HumanMemory },
      human: players[0],
      active: players,
      move,
      target: players.find((p) => p.id === targetId),
      swap: players.find((p) => p.id === swapId),
      chaos,
    });
  const vote = (voteTargetId: string) => {
    const table = engineOn(board, `${seed}:voto`, flags, { humanId: ME });
    return { table, result: table.roundTable({ voteTargetId }) };
  };
  const outsider = () => players.find((p) => p.id !== ME && !rivalry.ids.includes(p.id) && !matrix.isAllied(ME, p.id))!.id;
  return { ...board, flags, rivalry, engine, say, vote, outsider };
}
/** Mesas em que o jogador não é um dos dois nomes. */
const neutralTables = (count: number, options?: Parameters<typeof openTable>[1]) => {
  const tables = [];
  for (let i = 0; tables.length < count; i++) {
    const table = openTable(`n${i}`, options);
    if (!table.rivalry.ids.includes(ME)) tables.push(table);
  }
  return tables;
};

describe('o jogador à mesa', () => {
  it('a noite abre antes do voto e continua de onde parou, sem sentar todo mundo de novo', () => {
    const { engine, rivalry, flags, vote } = openTable('abre');
    expect(engine.events[0].text).toContain('se sentam à mesa redonda');
    expect(kinds(engine.events)).toContain(RIVALRY);
    expect(engine.events.some((e) => e.kind === VOTE)).toBe(false);
    expect(flags.rivalry!.voted).toBeUndefined();

    // O jogador vota em quem quiser, até fora dos dois nomes; os outros, não.
    const other = ['p3', 'p4', 'p5', 'p6'].find((id) => !rivalry.ids.includes(id))!;
    const { table, result } = vote(other);
    expect(table.events.some((e) => e.text.includes('se sentam à mesa redonda'))).toBe(false);
    expect(kinds(table.events)).not.toContain(RIVALRY);
    const votes = table.events.filter((e) => e.kind === VOTE).map((e) => e.playerIds);
    expect(votes.find(([voter]) => voter === ME)![1]).toBe(other);
    expect(votes.filter(([voter]) => voter !== ME).every(([, target]) => rivalry.ids.includes(target))).toBe(true);
    expect(result === null || rivalry.ids.includes(result.banishedId!)).toBe(true);
    expect(flags.rivalry!.voted).toBe(true);
  });

  it('com o jogador no castelo, o embate só existe se abriu a mesa', () => {
    for (let i = 0; i < 20; i++) {
      const flags: SimulationFlags = { human: {} };
      const engine = engineOn(castle(`x${i}`), `x${i}`, flags, { humanId: ME });
      engine.roundTable({ voteTargetId: 'p5' });
      expect(flags.rivalry).toBeUndefined();
    }
  });

  it('virar a mesa ou declarar o voto pesa contra o alvo; defender, a favor', () => {
    const votesOn = (id: string, table: ReturnType<typeof openTable>['vote'], mine: string) =>
      table(mine).table.events.filter((e) => e.kind === VOTE && e.playerIds[0] !== ME && e.playerIds[1] === id).length;
    const total = (move: RivalryMove | null) =>
      neutralTables(60, { trust: 65 }).reduce((sum, t) => {
        const [x, y] = t.rivalry.ids;
        if (move) t.say(move, x);
        return sum + votesOn(x, t.vote, y);
      }, 0);
    const silent = total(null);
    expect(total('PRESSURE')).toBeGreaterThan(silent * 1.1);
    expect(total('DECLARE')).toBeGreaterThan(silent * 1.05);
    expect(total('DEFEND')).toBeLessThan(silent * 0.9);
  });

  it('quem não confia no jogador faz o contrário do que ele pede', () => {
    for (const table of neutralTables(10, { trust: 8 })) {
      const [x] = table.rivalry.ids;
      table.say('PRESSURE', x);
      const moved = Object.values(table.rivalry.sway).map((names) => names[x]);
      expect(moved.length).toBeGreaterThan(0);
      expect(moved.every((points) => points < 0)).toBe(true);
    }
    for (const table of neutralTables(10, { trust: 80 })) {
      const [x] = table.rivalry.ids;
      table.say('PRESSURE', x);
      expect(Object.values(table.rivalry.sway).every((names) => names[x] > 0)).toBe(true);
    }
  });

  it('a mesa reage sem dizer quem mudou de ideia', () => {
    const reactions = [...banks.EFFECT_TURNED, ...banks.EFFECT_SOME, ...banks.EFFECT_HEARD, ...banks.EFFECT_WORSE];
    const seen = new Set<string>();
    for (const trust of [8, 50, 95]) {
      for (const table of neutralTables(25, { trust })) {
        const events = table.say('PRESSURE', table.rivalry.ids[0]);
        const last = events.at(-1)!;
        expect(reactions).toContain(last.text);
        expect(last.playerIds.every((id) => id === ME)).toBe(true);
        for (const [name, bank] of Object.entries({ turned: banks.EFFECT_TURNED, some: banks.EFFECT_SOME, heard: banks.EFFECT_HEARD, worse: banks.EFFECT_WORSE })) if (bank.includes(last.text)) seen.add(name);
      }
    }
    expect([...seen].sort()).toEqual(['heard', 'some', 'turned', 'worse']);
  });

  it('o que se diz por causa do jogador é dele, mesmo sem citar o nome; o bate-boca dos outros não é', () => {
    for (const move of ['DECLARE', 'PRESSURE', 'DEFEND', 'SWAP', 'CALM', 'SILENCE'] as const) {
      for (const table of neutralTables(15)) {
        const opening = table.engine.events.filter((e) => e.kind === CLASH && !e.isPrivate);
        expect(opening.map((e) => [...e.playerIds].sort())).toEqual([[...table.rivalry.ids].sort(), [...table.rivalry.ids].sort()]);
        const events = table.say(move, table.rivalry.ids[0], table.outsider());
        expect(events.length).toBeGreaterThan(0);
        expect(events.filter((e) => e.kind === CLASH).every((e) => e.playerIds.includes(ME))).toBe(true);
      }
    }
  });

  it('a fala contra alguém conta como acusação, a defesa fica na memória, e atacar um aliado rompe a aliança', () => {
    const [table] = neutralTables(1);
    const [x, y] = table.rivalry.ids;
    table.matrix.setAllied(ME, x, true);
    table.say('DECLARE', x);
    table.say('DEFEND', y);
    expect(table.flags.human).toMatchObject({ accused: [x], defended: [y] });
    expect(table.matrix.isAllied(ME, x)).toBe(false);
    expect(table.rivalry.declaredId).toBe(x);
    expect(table.rivalry.used).toEqual(['DECLARE', 'DEFEND']);
  });

  it('com o próprio nome na mira, a defesa é a dele, e só o rival responde', () => {
    let found = 0;
    for (let i = 0; found < 5; i++) {
      const table = openTable(`eu${i}`, { trust: 70 });
      if (!table.rivalry.ids.includes(ME)) continue;
      found++;
      const rival = table.rivalry.ids.find((id) => id !== ME)!;
      const events = table.say('DEFEND', rivalryTargets('DEFEND', table.rivalry.ids, ME)[0]);
      expect(banks.SAY_DEFEND_SELF).toContain(events[0].text);
      expect(events[1].playerIds[0]).toBe(rival);
      expect(table.flags.human!.defended).toBeUndefined();
      expect(Object.values(table.rivalry.sway).every((names) => names[ME] < 0)).toBe(true);
    }
  });

  it('trocar um nome: com a confiança da mesa costuma dar certo; sem ela, falha e pode sobrar para o jogador', () => {
    const outcomes = (trust: number) => {
      const seen = { changed: 0, refused: 0, turned: 0 };
      for (const table of neutralTables(80, { trust })) {
        const [out, stays] = table.rivalry.ids;
        const entering = table.outsider();
        const events = table.say('SWAP', out, entering);
        const { ids } = table.rivalry;
        expect(ids).toContain(ids.includes(out) ? out : stays);
        if (ids.includes(entering)) {
          seen.changed++;
          expect([...ids].sort()).toEqual([entering, stays].sort());
          expect(events.at(-1)).toMatchObject({ kind: RIVALRY, playerIds: ids });
          expect(table.flags.human).toMatchObject({ accused: [entering], defended: [out] });
        } else if (ids.includes(ME)) {
          seen.turned++;
          expect([...ids].sort()).toEqual([ME, stays].sort());
          expect(banks.SWAP_TURNED).toContain(events.find((e) => e.kind === CLASH && e.text !== events[0].text)!.text);
        } else {
          seen.refused++;
          expect([...ids].sort()).toEqual([out, stays].sort());
          expect(kinds(events)).not.toContain(RIVALRY);
        }
      }
      return seen;
    };
    const trusted = outcomes(90);
    const doubted = outcomes(15);
    expect(trusted.changed).toBeGreaterThan(40);
    expect(doubted.changed).toBeLessThan(trusted.changed);
    expect(doubted.turned).toBeGreaterThan(0);
    expect(doubted.refused).toBeGreaterThan(0);
  });

  it('o voto declarado em quem saiu da mira deixa de valer', () => {
    for (const table of neutralTables(30, { trust: 95 })) {
      const [out] = table.rivalry.ids;
      table.say('DECLARE', out);
      table.say('SWAP', out, table.outsider());
      expect(table.rivalry.declaredId).toBe(table.rivalry.ids.includes(out) ? out : undefined);
    }
  });

  it('pedir calma: se a mesa ouvir, qualquer um pode ser votado de novo; se não, o embate segue', () => {
    let calmed = 0;
    let others = 0;
    for (const table of neutralTables(60, { trust: 90 })) {
      const [x, y] = table.rivalry.ids;
      table.say('DECLARE', x);
      const events = table.say('CALM');
      if (!table.rivalry.calmed) {
        expect(banks.CALM_REFUSED).toContain(events.at(-1)!.text);
        expect(table.rivalry.declaredId).toBe(x);
        continue;
      }
      calmed++;
      expect(table.rivalry.declaredId).toBeUndefined();
      const votes = table.vote(y).table.events.filter((e) => e.kind === VOTE);
      if (votes.some((e) => !table.rivalry.ids.includes(e.playerIds[1]))) others++;
    }
    expect(calmed).toBeGreaterThan(15);
    expect(calmed).toBeLessThan(60);
    expect(others).toBeGreaterThan(0);
  });

  it('o silêncio só é notado se ele não disse nada antes', () => {
    const [quiet, loud] = neutralTables(2);
    expect(banks.SAY_SILENCE).toContain(quiet.say('SILENCE')[0].text);
    loud.say('DEFEND', loud.rivalry.ids[0]);
    expect(loud.say('SILENCE')).toEqual([]);
  });

  it('com loucura no máximo, a mesma fala às vezes sai pela culatra', () => {
    const signs = new Set<number>();
    for (const table of neutralTables(40, { trust: 90 })) {
      const [x] = table.rivalry.ids;
      table.say('PRESSURE', x, undefined, 1);
      for (const names of Object.values(table.rivalry.sway)) signs.add(Math.sign(names[x]));
    }
    expect([...signs].sort()).toEqual([-1, 1]);
  });

  it('quem declara um voto e escreve outro nome perde a confiança da mesa; quem cumpre, ganha um pouco', () => {
    const trustAround = (matrix: RelationshipMatrix, players: SimPlayer[]) => players.filter((p) => p.id !== ME).reduce((sum, p) => sum + matrix.get(p.id, ME).trust, 0);
    for (const kept of [true, false]) {
      const { players, matrix, rivalry, flags } = neutralTables(1)[0];
      const [x, y] = rivalry.ids;
      rivalry.declaredId = x;
      const before = trustAround(matrix, players);
      const votes = [{ voterId: ME, targetId: kept ? x : y, round: 1 }];
      const events = settleDeclaration({ matrix, active: players, store: flags, humanId: ME }, votes);
      if (kept) {
        expect(events).toEqual([]);
        expect(trustAround(matrix, players)).toBeGreaterThan(before);
        // Mesmo com o declarado já fora do castelo.
        expect(settleDeclaration({ matrix, active: players.filter((p) => p.id !== x), store: flags, humanId: ME }, votes)).toEqual([]);
      } else {
        expect(events).toEqual([expect.objectContaining({ kind: BETRAYAL, playerIds: [ME, x, y] })]);
        expect(trustAround(matrix, players)).toBeLessThan(before);
        // Banido(a), ninguém cobra mais nada dele.
        expect(settleDeclaration({ matrix, active: players.slice(1), store: flags, humanId: ME }, votes)).toEqual([]);
      }
    }
  });

  it('o voto declarado também vale na revotação: quem troca de nome no desempate é cobrado', () => {
    const { players, matrix, rivalry, flags } = neutralTables(1)[0];
    const [x, y] = rivalry.ids;
    rivalry.declaredId = x;
    const settle = (revote: string) =>
      settleDeclaration({ matrix, active: players, store: flags, humanId: ME }, [
        { voterId: ME, targetId: x, round: 1 },
        { voterId: ME, targetId: revote, round: 2 },
      ]);
    expect(settle(x)).toEqual([]);
    expect(settle(y)).toEqual([expect.objectContaining({ kind: BETRAYAL, playerIds: [ME, x, y] })]);
  });

  it('quem aceitou votar com o jogador em um dos dois nomes cumpre o combinado no embate', () => {
    let together = 0;
    const tables = neutralTables(40);
    for (const table of tables) {
      const [x] = table.rivalry.ids;
      const leaderId = table.players.find((p) => p.id !== ME && !table.rivalry.ids.includes(p.id) && !table.matrix.isAllied(p.id, x) && p.role === PlayerRole.FAITHFUL)!.id;
      table.flags.human!.votePledge = { day: 4, leaderId, targetId: x };
      const { table: voted } = table.vote(x);
      if (voted.events.some((e) => e.kind === VOTE && e.playerIds[0] === leaderId && e.playerIds[1] === x)) together++;
    }
    expect(together).toBeGreaterThan(tables.length * 0.6);
  });
});

it('a mesa redonda aceita frases da biblioteca sobre qualquer um: o que se disse de outros não muda o voto do embate', () => {
  const board = castle('biblioteca');
  const flags: SimulationFlags = {};
  const phrases = [
    { id: 'f1', text: '{user} aponta: "É {user1}!"', phase: PhrasePhase.ROUND_TABLE, tone: 'ACCUSATION', authorId: null },
    { id: 'f2', text: '{user} garante: "{user1} é Fiel."', phase: PhrasePhase.ROUND_TABLE, tone: 'DEFENSE', authorId: null },
  ];
  const engine = new SimulationEngine({
    rng: seededRng('biblioteca'),
    ...board,
    everyone: board.players,
    activeIds: board.players.map((p) => p.id),
    phrases: phrases as never,
    money: String,
    day: 4,
    flags,
    dynamics: { RIVALRY: { chance: 100 } },
  });
  const { votes } = engine.roundTable()!;
  expect(engine.events.some((e) => e.kind === SimulationEventKind.DIALOGUE)).toBe(true);
  expect(votes.every((v) => flags.rivalry!.ids.includes(v.targetId))).toBe(true);
});
