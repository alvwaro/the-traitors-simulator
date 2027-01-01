import { describe, expect, it } from 'vitest';
import { GamePhase, PhraseTone, PlayerRole, SimulationEventKind } from '../../src/domain/enums';
import { AllianceBook } from '../../src/domain/simulation/alliances';
import { approachHuman, LastTable } from '../../src/domain/simulation/approaches';
import { APPROACH_FALLOUT_TOGETHER } from '../../src/domain/simulation/dialogue/approach-game';
import { GossipStore, overhear, roomChatter, spreadGossip, statementOf, tellHuman } from '../../src/domain/simulation/gossip';
import { HumanMemory, performHumanAction } from '../../src/domain/simulation/humanActions';
import { NarratedEvent } from '../../src/domain/simulation/narration';
import { formPacts, settlePact } from '../../src/domain/simulation/pacts';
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

/** Em quem cada um votou na primeira rodada, na ordem em que a mesa ouviu (quem aparece de novo já está na revotação). */
function firstVotes(events: readonly NarratedEvent[]): Map<string, string> {
  const votes = new Map<string, string>();
  for (const event of events) {
    const [voterId, targetId] = event.playerIds;
    if (event.kind === SimulationEventKind.VOTE && !votes.has(voterId)) votes.set(voterId, targetId);
  }
  return votes;
}

/**
 * Mesa em que p2 combinou com o jogador (p0) o voto em p7. Quem puxa um combinado quase sempre cumpre: a mesa se
 * repete, com outra semente, até os votos saírem como o teste precisa.
 */
function pledgedTable(humanVote: string, wanted: (votes: ReadonlyMap<string, string>) => boolean) {
  for (let seed = 0; seed < 1000; seed++) {
    const players = cast(8);
    const matrix = neutral(players);
    const flags: SimulationFlags = { human: { votePledge: { day: 3, leaderId: 'p2', targetId: 'p7' } } };
    const engine = new SimulationEngine({ rng: seededRng(`combinado${seed}`), matrix, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: String, day: 3, flags, humanId: 'p0' });
    engine.roundTable({ voteTargetId: humanVote });
    const votes = firstVotes(engine.events);
    if (wanted(votes)) return { events: engine.events, matrix, votes };
  }
  throw new Error('Nenhuma semente deu os votos que o teste precisa');
}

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

  it('quem chamou o jogador e votou em outro nome é quem traiu: nada de "votaram juntos", nem confiança de brinde', () => {
    const { events, matrix, votes } = pledgedTable('p7', (v) => v.get('p2') !== 'p7' && v.get('p2') !== 'p0');
    expect(events.some((e) => e.text.includes('{user} confirma com {user1}'))).toBe(true);
    expect(events.filter((e) => e.text.includes('votaram juntos'))).toEqual([]);
    const betrayals = events.filter((e) => e.kind === SimulationEventKind.BETRAYAL);
    expect(betrayals).toEqual([expect.objectContaining({ tone: PhraseTone.CONFLICT, isPrivate: true, playerIds: ['p2', 'p0', 'p7', votes.get('p2')] })]);
    expect(matrix.get('p2', 'p0').trust).toBeLessThanOrEqual(55);
    expect(matrix.get('p0', 'p2').trust).toBeLessThan(45);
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

describe('a cobrança do combinado depois dos votos', () => {
  const [me, leader, ana, bia, target, other] = ['eu', 'lider', 'ana', 'bia', 'alvo', 'outro'];

  /** Cobra o combinado de `leader` sobre `target`. `written`: o nome que cada um escreveu na primeira rodada. */
  function settle(written: Record<string, string>, { memberIds = [], revote = {} }: { memberIds?: string[]; revote?: Record<string, string> } = {}) {
    const players = cast(6).map((p, i) => ({ ...p, id: [me, leader, ana, bia, target, other][i] }));
    const matrix = neutral(players);
    const inRound = (round: number, names: Record<string, string>) => Object.entries(names).map(([voterId, targetId]) => ({ voterId, targetId, round }));
    const events = settlePact({
      matrix,
      pact: { leaderId: leader, memberIds, targetId: target, withHuman: me in written },
      votes: [...inRound(1, written), ...inRound(2, revote)],
      byId: new Map(players.map((p) => [p.id, p])),
      human: players[0],
    });
    return { events, trust: (from: string, to: string) => matrix.get(from, to).trust };
  }

  const told = (kind: SimulationEventKind, tone: PhraseTone, text: string, playerIds: string[]) => ({ kind, tone, text, playerIds, isPrivate: true });
  const betrayal = (text: string, playerIds: string[]) => told(SimulationEventKind.BETRAYAL, PhraseTone.CONFLICT, text, playerIds);

  it('os dois cumpriram: votaram juntos, e quem chamou confia mais no jogador', () => {
    const { events, trust } = settle({ [me]: target, [leader]: target });
    expect(events).toEqual([told(SimulationEventKind.ALLIANCE, PhraseTone.ALLIANCE, '{user} e {user1} votaram juntos em {user2}, como tinham combinado.', [leader, me, target])]);
    expect(trust(leader, me)).toBeGreaterThan(55);
  });

  it('só quem chamou furou: a narração diz em quem votou, mesmo quando foi no próprio jogador', () => {
    const text = '{user} furou o próprio combinado com {user1}: o voto era {user2}, mas na hora escreveu o nome de {user3}.';
    for (const instead of [other, me]) {
      const { events, trust } = settle({ [me]: target, [leader]: instead });
      expect(events).toEqual([betrayal(text, [leader, me, target, instead])]);
      expect(trust(leader, me)).toBe(55);
      expect(trust(me, leader)).toBeLessThan(55);
    }
  });

  it('só o jogador furou: quem chamou viu e não esquece', () => {
    const { events, trust } = settle({ [me]: other, [leader]: target });
    expect(events).toEqual([betrayal('{user} viu que {user1} não votou em {user2}, como tinham combinado. Não vai esquecer.', [leader, me, target])]);
    expect(trust(leader, me)).toBeLessThan(40);
    expect(trust(me, leader)).toBe(55);
  });

  it('os dois furaram: uma frase só, e ninguém cobra ninguém', () => {
    const { events, trust } = settle({ [me]: other, [leader]: ana });
    expect(events).toEqual([betrayal('O combinado de {user} com {user1} ficou só na conversa: nenhum dos dois votou em {user2}.', [leader, me, target])]);
    expect([trust(leader, me), trust(me, leader)]).toEqual([55, 55]);
  });

  it('o líder furou e os membros cumpriram: eles é que perdem a confiança nele, sem bônus para ninguém', () => {
    const { events, trust } = settle({ [leader]: other, [ana]: target, [bia]: target }, { memberIds: [ana, bia] });
    expect(events).toEqual([betrayal('{user} furou o próprio combinado com {user1} e {user2}: não votou em {user3}.', [leader, ana, bia, target])]);
    expect([trust(leader, ana), trust(leader, bia)]).toEqual([55, 55]);
    expect([trust(ana, leader), trust(bia, leader)]).toEqual([40, 40]);
  });

  it('o líder e parte dos membros furaram: só quem cumpriu reclama, e quem furou não leva bronca de quem também furou', () => {
    const { events, trust } = settle({ [leader]: other, [ana]: target, [bia]: other }, { memberIds: [ana, bia] });
    expect(events).toEqual([betrayal('{user} furou o próprio combinado com {user1}: não votou em {user2}.', [leader, ana, target])]);
    expect(trust(leader, bia)).toBe(55);
    expect(trust(bia, leader)).toBe(55);
  });

  it('ninguém cumpriu: o combinado não saiu da conversa', () => {
    const { events } = settle({ [leader]: other, [ana]: other, [bia]: leader }, { memberIds: [ana, bia] });
    expect(events).toEqual([betrayal('O combinado de {user} com {user1} e {user2} ficou só na conversa: nenhum deles votou em {user3}.', [leader, ana, bia, target])]);
  });

  it('o líder cumpriu: agradece a quem votou junto e cobra quem não votou', () => {
    const { events, trust } = settle({ [leader]: target, [ana]: target, [bia]: other }, { memberIds: [ana, bia] });
    expect(events).toEqual([betrayal('{user} furou o combinado com {user1}: não votou em {user2}.', [bia, leader, target])]);
    expect(trust(leader, ana)).toBeGreaterThan(55);
    expect(trust(leader, bia)).toBe(40);
  });

  it('a conta é da primeira rodada: o que se escreve na revotação não muda quem cumpriu', () => {
    const { events } = settle({ [me]: target, [leader]: other }, { revote: { [me]: other, [leader]: target } });
    expect(events).toEqual([expect.objectContaining({ kind: SimulationEventKind.BETRAYAL, playerIds: [leader, me, target, other] })]);
  });

  it('quem já deu a palavra ao jogador não entra no combinado de outra pessoa', () => {
    const players = cast(8);
    const m = neutral(players);
    m.set('p5', 'p6', { trust: 5, hatred: 70 });
    for (const id of ['p2', 'p3']) m.set(id, 'p5', { trust: 95, liking: 80 });
    const invited = (promisedId?: string) =>
      Array.from({ length: 40 }, (_, seed) => formPacts(seededRng(`palavra${seed}`), m, players, 'p0', [], promisedId)).filter((pacts) => pacts.some((p) => p.leaderId === 'p5' && p.memberIds.includes('p2')));
    expect(invited().length).toBeGreaterThan(10);
    expect(invited('p2')).toEqual([]);
  });

  it('deu empate com o nome combinado: quem cumpriu repete o voto, mesmo quando a mesa espera o jogador', () => {
    let waited = 0;
    for (let seed = 0; seed < 400 && waited < 15; seed++) {
      const players = cast(7);
      const ids = players.map((p) => p.id);
      const matrix = neutral(players);
      const flags: SimulationFlags = { human: { votePledge: { day: 3, leaderId: 'p2', targetId: 'p6' } } };
      const engine = (name: string) => new SimulationEngine({ rng: seededRng(`${name}${seed}`), matrix, everyone: players, activeIds: ids, phrases: [], money: String, day: 3, flags, humanId: 'p0' });
      const first = engine('empate');
      first.roundTable({ voteTargetId: 'p6' });
      const tied = flags.pendingRevote?.tiedIds ?? [];
      if (firstVotes(first.events).get('p2') !== 'p6' || !tied.includes('p6') || tied.includes('p2')) continue;
      waited++;
      const second = engine('revotação');
      second.roundTable({ voteTargetId: 'p6' });
      expect(firstVotes(second.events).get('p2')).toBe('p6');
    }
    expect(waited).toBe(15);
  });
});

describe('combinados na torre', () => {
  /** A noite em que o parceiro (p1) combinou com o jogador (p0) matar p4. */
  function towerNight(murderTargetId: string, tower: Partial<NonNullable<HumanMemory['tower']>> = { pledges: { p1: 'p4' } }) {
    const players = cast(8, 2);
    const matrix = neutral(players);
    const flags: SimulationFlags = { human: { tower: { day: 3, pledges: {}, spares: {}, recruits: {}, ...tower } } };
    const engine = new SimulationEngine({ rng: seededRng('torre'), matrix, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: String, day: 3, flags, humanId: 'p0', dynamics: {} });
    engine.traitorsMeeting({ originalTraitors: 2, recruitmentsSoFar: 0, declinedIds: [], recruitedLastNight: false }, { murderTargetId });
    return { events: engine.events, matrix };
  }

  it('o parceiro cumpre; se o jogador escolheu outro nome, é ele quem furou, e o parceiro não esquece', () => {
    const kept = towerNight('p4');
    expect(kept.events).toContainEqual(expect.objectContaining({ text: '{user} cumpre o combinado com {user1} e vota em {user2}.', playerIds: ['p1', 'p0', 'p4'] }));
    expect(kept.matrix.get('p1', 'p0').trust).toBe(55);

    const broke = towerNight('p5');
    expect(broke.events.filter((e) => e.text.includes('cumpre o combinado'))).toEqual([]);
    expect(broke.events).toContainEqual(
      expect.objectContaining({
        kind: SimulationEventKind.SECRET,
        tone: PhraseTone.CONFLICT,
        text: '{user} vota em {user1}, como combinou com {user2}, e só então vê que {user2} escolheu {user3}. Não vai esquecer.',
        playerIds: ['p1', 'p4', 'p0', 'p5'],
      }),
    );
    expect(broke.matrix.get('p1', 'p0').trust).toBe(40);
  });

  it('só diz que o parceiro poupou alguém quando o voto dele foi mesmo em outra pessoa', () => {
    const everyone = ['p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
    const voteAfterSparing = (ids: string[]) => towerNight('p4', { spares: { p1: ids } }).events.find((e) => e.playerIds[0] === 'p1' && e.text.includes('sugere'))!;
    expect(voteAfterSparing(['p4'])).toMatchObject({ text: '{user} poupa quem você pediu e sugere {user1}.' });
    expect(voteAfterSparing(['p4']).playerIds[1]).not.toBe('p4');
    expect(voteAfterSparing(everyone)).toMatchObject({ text: '{user} sugere {user1}.' });
  });
});

describe('o voto de ontem, quando houve revotação', () => {
  const players = cast(4);
  const banished = { ...players[3], id: 'p9' };
  const byId = new Map([...players, banished].map((p) => [p.id, p]));
  const vote = (voterId: string, targetId: string) => ({ voterId, targetId });
  const yesterday: LastTable = { day: 3, banishedId: banished.id, traitor: true, votes: [] };

  /** O que p1 vem dizer ao jogador (p0) no café, em várias manhãs. */
  function visits(lastTable: LastTable): string[] {
    return Array.from({ length: 60 }, (_, i) => {
      const [human, friend] = players;
      const matrix = neutral(players);
      matrix.set(friend.id, human.id, { trust: 90, liking: 40 });
      const alliances = new AllianceBook(matrix, {}, players.map((p) => p.id));
      return approachHuman({ rng: seededRng(`manhã${i}`), matrix, alliances, human, active: [human, friend], byId, moment: 'BREAKFAST', phase: GamePhase.BREAKFAST, day: 4, memory: {}, lastTable }).events;
    }).flat().map((e) => e.text);
  }

  it('"votamos juntos" só quando os dois escreveram o mesmo nome também no desempate', () => {
    const together = (mine: string, theirs: string) =>
      visits({ ...yesterday, votes: [vote('p0', 'p2'), vote('p1', 'p2')], revote: [vote('p0', mine), vote('p1', theirs)] }).filter((text) => APPROACH_FALLOUT_TOGETHER.includes(text));
    expect(together('p2', 'p2').length).toBeGreaterThan(0);
    expect(together('p3', 'p2')).toEqual([]);
  });

  it('"por que você não votou nele(a)?" não vai para quem votou no desempate', () => {
    let asked = 0;
    for (let seed = 0; seed < 60; seed++) {
      const seated = cast(6);
      const lastTable: LastTable = {
        ...yesterday,
        votes: [vote('p1', 'p9'), vote('p2', 'p9'), vote('p3', 'p4'), vote('p5', 'p4'), vote('p4', 'p9')],
        revote: [vote('p1', 'p9'), vote('p2', 'p9'), vote('p3', 'p9'), vote('p5', 'p4')],
      };
      const engine = new SimulationEngine({
        rng: seededRng(`cobrança${seed}`),
        matrix: neutral([...seated, banished]),
        everyone: [...seated, banished],
        activeIds: seated.slice(1).map((p) => p.id),
        phrases: [],
        money: String,
        day: 4,
        flags: { lastTable },
        dynamics: {},
      });
      engine.roundTable();
      const charged = engine.events.filter((e) => e.text.includes('Por que você não votou em {user2}?'));
      for (const { playerIds } of charged) expect(playerIds.slice(1)).toEqual(['p5', 'p9']);
      asked += charged.length;
    }
    expect(asked).toBeGreaterThan(20);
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

describe('"De quem você suspeita?"', () => {
  /** A sós com alguém (o segundo do elenco), com o resto do castelo em outro lugar. */
  function askAlone(players: SimPlayer[], matrix: RelationshipMatrix, seed = 'pergunta') {
    const [human, target] = players;
    const events = performHumanAction({
      rng: seededRng(seed),
      matrix,
      alliances: new AllianceBook(matrix, {}, players.map((p) => p.id)),
      human,
      target,
      present: [human, target],
      active: players,
      action: 'ASK',
      phase: GamePhase.MISSION,
      day: 3,
      memory: {},
    });
    const named = events.flatMap((e) => e.playerIds).filter((id) => id !== human.id && id !== target.id);
    return { named: [...new Set(named)], answer: events.at(-1)! };
  }

  it('numa sala com uma pessoa só, ela cita de quem mais desconfia no castelo, mesmo que não esteja ali', () => {
    const players = cast(7);
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const m = neutral(players);
      m.set('p1', 'p4', { trust: 8 });
      expect(askAlone(players, m, seed).named).toEqual(['p4']);
    }
  });

  it('o jogador continua podendo ser citado, se for mesmo o mais suspeito', () => {
    const players = cast(7);
    const m = neutral(players);
    m.set('p1', 'p0', { trust: 30 });
    const { named, answer } = askAlone(players, m);
    expect(named).toEqual([]);
    expect(answer.tone).toBe(PhraseTone.SUSPICION);
  });

  it('o Traidor mente com quem o castelo inteiro já olha torto, e nunca entrega o parceiro', () => {
    const players = cast(7).map((p, i) => (i === 1 || i === 5 ? { ...p, role: PlayerRole.TRAITOR } : p));
    const m = neutral(players);
    for (const { id } of players) {
      if (id !== 'p5') m.set(id, 'p5', { trust: 5 });
      if (id !== 'p4') m.set(id, 'p4', { trust: 15 });
    }
    expect(askAlone(players, m).named).toEqual(['p4']);
  });

  it('só a escolha olha para o castelo inteiro: quem está fora da sala não ouve nem muda de opinião', () => {
    const players = cast(7);
    const m = neutral(players);
    m.set('p1', 'p4', { trust: 8 });
    const opinions = () => players.slice(2).flatMap((p) => ['p0', 'p1'].map((about) => ({ ...m.get(p.id, about) })));
    const before = opinions();
    askAlone(players, m);
    expect(opinions()).toEqual(before);
  });
});
