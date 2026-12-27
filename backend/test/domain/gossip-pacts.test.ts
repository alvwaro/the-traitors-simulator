import { describe, expect, it } from 'vitest';
import { GamePhase, PlayerRole, SimulationEventKind } from '../../src/domain/enums';
import { AllianceBook } from '../../src/domain/simulation/alliances';
import { GossipStore, overhear, roomChatter, spreadGossip, statementOf, tellHuman } from '../../src/domain/simulation/gossip';
import { HumanMemory, performHumanAction } from '../../src/domain/simulation/humanActions';
import { formPacts } from '../../src/domain/simulation/pacts';
import { RelationshipMatrix } from '../../src/domain/simulation/RelationshipMatrix';
import { seededRng } from '../../src/domain/simulation/random';
import { RoomPlacement } from '../../src/domain/simulation/rooms';
import { SimulationEngine, SimulationFlags } from '../../src/domain/simulation/SimulationEngine';
import { Social } from '../../src/domain/simulation/social';
import { SimPlayer, traitsOf } from '../../src/domain/simulation/traits';

/** Elenco de teste: os primeiros `traitors` são Traidores; todos com traços neutros. */
function cast(size: number, traitors = 0): SimPlayer[] {
  return Array.from({ length: size }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    role: i < traitors ? PlayerRole.TRAITOR : PlayerRole.FAITHFUL,
    behaviorIds: [],
    traits: traitsOf([]),
  }));
}

/** Matriz em que todo mundo é neutro com todo mundo. */
function neutral(players: SimPlayer[]): RelationshipMatrix {
  const m = new RelationshipMatrix();
  for (const a of players) for (const b of players) if (a !== b) m.set(a.id, b.id, { trust: 55, liking: 55, hatred: 5 });
  return m;
}

/** Sorteio que sempre dá "sim" (0) para as chances e o primeiro da lista. */
const always = () => 0;

describe('fofoca: só o que cada um sente de verdade', () => {
  it('sem sentimento forte, ninguém fala de ninguém; com desconfiança, acusa; com ódio, fala mal', () => {
    const [a, b, c] = cast(3);
    const m = neutral([a, b, c]);
    expect(statementOf(m, a, [b, c])).toBeNull();
    m.set(a.id, b.id, { trust: 25 });
    expect(statementOf(m, a, [b, c])).toMatchObject({ about: b, kind: 'ACCUSE' });
    m.set(a.id, c.id, { hatred: 90 });
    expect(statementOf(m, a, [b, c])).toMatchObject({ about: c, kind: 'INSULT' });
  });

  it('o traidor acusa o fiel que desconfia dele e nunca entrega o parceiro', () => {
    const players = cast(4, 2);
    const [t1, t2, f1] = players;
    const m = neutral(players);
    m.set(t1.id, t2.id, { trust: 5, hatred: 50 });
    m.set(f1.id, t1.id, { trust: 15 });
    expect(statementOf(m, t1, players)).toMatchObject({ about: f1, kind: 'ACCUSE' });
  });

  it('o que se fala num cômodo fica nele: quem estava lá sabe; o citado só sabe quando alguém conta', () => {
    const players = cast(6);
    const [human, a, b, c, d, e] = players;
    const m = neutral(players);
    m.set(a.id, human.id, { trust: 20 }); // a desconfia de você
    m.set(b.id, human.id, { liking: 72, trust: 60 }); // b gosta de você (sem nada forte a dizer)
    const placement: RoomPlacement = {
      day: 2,
      phase: GamePhase.MISSION,
      open: ['KITCHEN', 'LIBRARY'],
      where: { [a.id]: 'KITCHEN', [b.id]: 'KITCHEN', [c.id]: 'LIBRARY', [d.id]: 'LIBRARY', [e.id]: 'LIBRARY' },
    };
    const store: GossipStore = {};
    const events = roomChatter({ rng: always, matrix: m, store, placement, npcs: [a, b, c, d, e], human, humanRoom: 'LIBRARY' });
    const rumor = store.rumors!.find((r) => r.speakerId === a.id)!;
    expect(rumor).toMatchObject({ aboutId: human.id, kind: 'ACCUSE', room: 'KITCHEN', witnessIds: [b.id] });
    expect(rumor.knownBy).not.toContain(human.id);
    // O que falaram de você não aparece na narrativa: você só descobre de boca em boca.
    expect(events.some((ev) => ev.playerIds.includes(human.id))).toBe(false);
    // Na biblioteca ninguém ouviu nada disso: quem está lá não pode contar.
    expect(tellHuman(always, m, store, [c, d, e], human, 2)).toBeNull();
    // b estava na cozinha e gosta mais de você do que de a: conta.
    const told = tellHuman(always, m, store, [b], human, 2)!;
    expect(told.text).toContain('estava falando de você na cozinha');
    expect(told.playerIds).toEqual([b.id, a.id, human.id]);
    expect(told.isPrivate).toBe(true);
    expect(rumor.knownBy).toContain(human.id);
    // Contado uma vez, não se repete.
    expect(tellHuman(always, m, store, [b], human, 2)).toBeNull();
  });

  it('ao entrar, o jogador pega a conversa no meio (os marcadores seguem a ordem do texto)', () => {
    const players = cast(4);
    const [human, a, b, c] = players;
    const m = neutral(players);
    m.set(a.id, c.id, { hatred: 90 });
    const store: GossipStore = {};
    const caught = overhear(always, m, store, [a, b], players, human, { day: 3, phase: GamePhase.MISSION, room: 'BILLIARDS' })!;
    expect(caught.text).toBe('Ao entrar na sala de bilhar, você pega {user} falando mal de {user2} para {user1}.');
    // {user} = a, {user2} (citado) aparece antes de {user1} (quem ouve).
    expect(caught.playerIds).toEqual([a.id, c.id, b.id, human.id]);
    expect(store.rumors![0].knownBy).toEqual(expect.arrayContaining([human.id, b.id]));
  });

  it('o que o jogador disse chega ao citado por quem gosta dele, e o citado vem tirar satisfação', () => {
    const players = cast(4);
    const [human, a, b] = players;
    const m = neutral(players);
    m.set(b.id, a.id, { liking: 80 });
    const store: GossipStore = {
      rumors: [{ id: 1, day: 2, phase: GamePhase.MISSION, room: 'KITCHEN', speakerId: human.id, aboutId: a.id, kind: 'ACCUSE', witnessIds: [b.id], knownBy: [human.id, b.id] }],
    };
    const before = m.get(a.id, human.id);
    m.set(a.id, human.id, { hatred: 40 });
    const events = spreadGossip(always, m, store, players, human, 3);
    expect(store.rumors![0].knownBy).toContain(a.id);
    expect(m.get(a.id, human.id).trust).toBeLessThan(before.trust);
    expect(events).toEqual([expect.objectContaining({ kind: SimulationEventKind.APPROACH, text: expect.stringContaining('Me contaram o que você disse de mim na cozinha') })]);
  });
});

describe('combinados de voto e inimigos mortais', () => {
  it('quem tem um alvo forte junta quem confia nele, e quem entrou vota no alvo de verdade', () => {
    let together = 0;
    let runs = 0;
    for (let seed = 0; seed < 30; seed++) {
      const players = cast(8);
      const m = neutral(players);
      m.set('p2', 'p7', { trust: 10, hatred: 60 });
      for (const id of ['p3', 'p4']) {
        m.set(id, 'p2', { trust: 85, liking: 75 });
        m.set(id, 'p7', { trust: 40, liking: 40 });
      }
      const pacts = formPacts(seededRng(`f${seed}`), m, players);
      const pact = pacts.find((p) => p.leaderId === 'p2');
      if (!pact) continue;
      expect(pact.targetId).toBe('p7');
      const flags: SimulationFlags = {};
      const engine = new SimulationEngine({ rng: seededRng(`t${seed}`), matrix: m, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: String, day: 3, flags });
      const result = engine.roundTable()!;
      const narrated = engine.events.find((e) => e.text.startsWith('Antes de votar, {user} fechou com'));
      if (!narrated) continue;
      runs++;
      const members = narrated.playerIds.slice(0, -1);
      const target = narrated.playerIds.at(-1);
      const kept = members.filter((id) => result.votes.find((v) => v.round === 1 && v.voterId === id)?.targetId === target).length;
      if (kept === members.length) together++;
    }
    expect(runs).toBeGreaterThan(5);
    expect(together / runs).toBeGreaterThan(0.6);
  });

  it('o jogador que combinou um voto e votou em outro é notado (e quem chamou não esquece)', () => {
    const players = cast(8);
    const [human] = players;
    const m = neutral(players);
    const flags: SimulationFlags = { human: { votePledge: { day: 3, leaderId: 'p2', targetId: 'p7' } } };
    const engine = new SimulationEngine({ rng: seededRng('pledge'), matrix: m, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: String, day: 3, flags, humanId: human.id });
    const trustBefore = m.get('p2', human.id).trust;
    engine.roundTable({ voteTargetId: 'p5' });
    expect(engine.events.some((e) => e.text.includes('{user} confirma com {user1}') && e.playerIds[0] === 'p2')).toBe(true);
    const broke = engine.events.find((e) => e.text.startsWith('{user} viu que {user1} não votou em {user2}'));
    expect(broke?.playerIds).toEqual(['p2', human.id, 'p7']);
    expect(m.get('p2', human.id).trust).toBeLessThan(trustBefore);
  });

  it('ódio que passa do ponto vira inimizade mortal, declarada à mesa', () => {
    const players = cast(7);
    const m = neutral(players);
    m.set('p1', 'p4', { hatred: 92 });
    const flags: SimulationFlags = {};
    const engine = new SimulationEngine({ rng: seededRng('feud'), matrix: m, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: String, day: 3, flags, dynamics: {} });
    engine.breakfast({});
    expect(flags.feuds).toEqual([{ aId: 'p1', bId: 'p4', day: 3 }]);
    expect(engine.events.some((e) => e.text.startsWith('Entre {user} e {user1} já não tem volta') && e.playerIds.join() === 'p1,p4')).toBe(true);
  });
});

describe('alianças', () => {
  it('quem vota num aliado sai da aliança (vale o que está nas alianças, não só a marca da matriz)', () => {
    const players = cast(4);
    const [a, b] = players;
    const m = neutral(players);
    const book = new AllianceBook(m, { alliances: [{ id: 'a1', memberIds: [a.id, b.id, 'p2'] }] }, players.map((p) => p.id));
    const social = new Social(always, m, () => players, book);
    expect(social.vote(a, b)).toBe(true);
    expect(book.shared(a.id, b.id)).toHaveLength(0);
    expect(book.get('a1')!.memberIds).toEqual([b.id, 'p2']);
  });

  it('o jogador chama alguém para uma das alianças dele (ou para uma nova) e não tem limite de alianças', () => {
    const players = cast(9);
    const [human, ...npcs] = players;
    const m = neutral(players);
    // Você já está em quatro alianças: ninguém sabe disso, então não há limite.
    const store = { alliances: [1, 2, 3, 4].map((n) => ({ id: `a${n}`, memberIds: [human.id, npcs[n].id] })) };
    const book = new AllianceBook(m, store, players.map((p) => p.id));
    const target = npcs[6];
    m.set(target.id, human.id, { trust: 100, liking: 90 });
    const memory: HumanMemory = {};
    const talk = (allianceId: string | null, seed: string) =>
      performHumanAction({ rng: seededRng(seed), matrix: m, alliances: book, human, target, present: players, active: players, action: 'ALLIANCE', phase: GamePhase.MISSION, day: 3, memory, allianceId });
    for (let i = 0; i < 20 && !book.get('a2')!.memberIds.includes(target.id); i++) talk('a2', `grupo${i}`);
    expect(book.get('a2')!.memberIds).toEqual([human.id, npcs[2].id, target.id]);

    const other = npcs[7];
    m.set(other.id, human.id, { trust: 100, liking: 90 });
    for (let i = 0; i < 20 && !book.of(human.id).some((g) => g.memberIds.length === 2 && g.memberIds.includes(other.id)); i++) {
      performHumanAction({ rng: seededRng(`nova${i}`), matrix: m, alliances: book, human, target: other, present: players, active: players, action: 'ALLIANCE', phase: GamePhase.MISSION, day: 3, memory, allianceId: null });
    }
    expect(book.of(human.id)).toHaveLength(5);
  });

  it('num cômodo, todo mundo ali ouve e ninguém de fora ouve; o que foi dito vira fofoca', () => {
    const players = cast(6);
    const [human, target, ...rest] = players;
    const m = neutral(players);
    const store: GossipStore = {};
    const inRoom = [human, target, rest[0], rest[1]];
    const events = performHumanAction({
      rng: seededRng('sala'),
      matrix: m,
      alliances: new AllianceBook(m, {}, players.map((p) => p.id)),
      human,
      target,
      present: inRoom,
      active: players,
      action: 'ACCUSE',
      phase: GamePhase.MISSION,
      day: 3,
      memory: {},
      room: 'LIBRARY',
      gossip: store,
    });
    expect(store.rumors).toEqual([expect.objectContaining({ speakerId: human.id, aboutId: target.id, kind: 'ACCUSE', room: 'LIBRARY' })]);
    expect(store.rumors![0].witnessIds.sort()).toEqual([rest[0].id, rest[1].id].sort());
    // Ninguém fora do cômodo mudou de opinião.
    for (const outside of rest.slice(2)) expect(m.get(outside.id, target.id).trust).toBe(55);
    const room = events.find((e) => e.kind === SimulationEventKind.REACTION && e.text.startsWith('Na biblioteca:'));
    if (room) expect(room.playerIds.every((id) => inRoom.some((p) => p.id === id))).toBe(true);
  });
});
