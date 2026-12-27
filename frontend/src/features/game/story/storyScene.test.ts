import { describe, expect, it } from 'vitest';
import type { DayHistory, GameState, Player, RoundTableRecord, SeasonHistory, TraitorMeetingRecord } from '../../../domain/models';
import type { GameContextValue } from '../context/GameContext';
import { chestsStoryScene, shieldScene, storyScene, votesScene } from './storyScene';

const victim = { id: 'v1', name: 'Ana', status: 'MURDERED' } as Player;
const draft = { conversations: [], shieldIds: [], hiddenShieldIds: [], votes: [] };

/** Conclave de hoje: `meeting` null = a reunião ainda não foi registrada. */
function conclave(meeting: TraitorMeetingRecord | null): GameContextValue {
  return {
    seasonId: 's1',
    state: { phase: 'TRAITORS_MEETING', activePlayers: [] } as unknown as GameState,
    history: { players: [victim] } as unknown as SeasonHistory,
    phrases: [],
    playersById: new Map([[victim.id, victim]]),
    today: { traitorsMeeting: meeting, missions: [], roundTables: [] } as unknown as DayHistory,
    yesterday: undefined,
    refresh: () => undefined,
  };
}

const meeting = (murder: TraitorMeetingRecord['murder']): TraitorMeetingRecord => ({
  id: 'm1',
  dayId: 'd1',
  murder,
  recruitments: [],
  notes: null,
  createdAt: '2026-01-01T00:00:00Z',
});

describe('arte do conclave (Estilizar para o Instagram)', () => {
  it('enquanto a reunião não foi registrada, mostra a torre', () => {
    expect(storyScene(conclave(null), draft)).toEqual({ kind: 'tower' });
  });

  it('sem assassinato, avisa que ninguém morreu', () => {
    expect(storyScene(conclave(meeting(null)), draft)).toEqual({ kind: 'noMurder' });
  });

  it('com o alvo salvo pelo escudo, também ninguém morreu (sem revelar quem era o alvo)', () => {
    const scene = storyScene(conclave(meeting({ id: 'x', targetId: victim.id, outcome: 'BLOCKED_BY_SHIELD' })), draft);
    expect(scene).toEqual({ kind: 'noMurder', detail: 'O alvo dos Traidores estava protegido por um escudo.' });
  });

  it('com assassinato, mostra a vítima', () => {
    const scene = storyScene(conclave(meeting({ id: 'x', targetId: victim.id, outcome: 'SUCCESS' })), draft);
    expect(scene).toMatchObject({ kind: 'elimination', player: victim, status: 'MURDERED', headline: 'Ana foi assassinado(a)' });
    expect(storyScene(conclave(meeting({ id: 'x', targetId: 'desconhecido', outcome: 'SUCCESS' })), draft)).toMatchObject({ kind: 'wall' });
  });
});

describe('arte dos escudos', () => {
  const ana = { id: 'a', name: 'Ana', status: 'ACTIVE' } as Player;
  const bia = { id: 'b', name: 'Bia', status: 'ACTIVE' } as Player;
  const caio = { id: 'c', name: 'Caio', status: 'ACTIVE' } as Player;
  const reward = (playerId: string, hidden = false) => ({ id: playerId, missionId: 'm', playerId, rewardType: 'SHIELD' as const, hidden });
  const game = (missions: unknown[]): GameContextValue =>
    ({
      state: { phase: 'MISSION', activePlayers: [ana, bia, caio] },
      history: { players: [ana, bia, caio] },
      playersById: new Map([ana, bia, caio].map((p) => [p.id, p])),
      today: { missions, roundTables: [], traitorsMeeting: null },
    }) as unknown as GameContextValue;

  it('escudo escondido vira "?" e não entra com foto', () => {
    const g = game([{ id: 'm', name: 'Barco', prizeEarned: 0, rewards: [reward('a'), reward('b', true)] }]);
    expect(shieldScene(g, [])).toEqual({ kind: 'shields', players: [ana], hidden: 1 });
    expect(storyScene(g, draft)).toMatchObject({ kind: 'mission', shielded: [ana], hidden: 1 });
  });

  it('soma os escondidos do formulário e o escudo misterioso da simulação conta um "?" só', () => {
    const g = game([{ id: 'm', name: 'Barco', prizeEarned: 0, shieldsHidden: true, rewards: [] }]);
    expect(shieldScene(g, ['c'], ['c'])).toEqual({ kind: 'shields', players: [], hidden: 2 });
  });
});

describe('artes da mesa: sempre a rodada atual', () => {
  const seat = (id: string, name: string, extra: Partial<Player> = {}) => ({ id, name, status: 'ACTIVE', role: 'FAITHFUL', ...extra }) as Player;
  const ana = seat('a', 'Ana', { role: 'TRAITOR' });
  const bia = seat('b', 'Bia');
  const caio = seat('c', 'Caio');
  const dani = seat('d', 'Dani', { status: 'BANISHED' });
  const vote = (voterId: string, targetId: string, round = 1) => ({ id: `${voterId}${targetId}${round}`, voterId, targetId, round });
  const choice = (voterId: string, banish = false) => ({ id: voterId, voterId, choice: banish ? ('BANISH_AGAIN' as const) : ('END_GAME' as const) });
  const table = (extra: Partial<RoundTableRecord>): RoundTableRecord => ({
    id: 't',
    dayId: 'd1',
    kind: 'ENDGAME',
    sequence: 1,
    banishedPlayerId: null,
    votes: [],
    endgameVotes: [],
    chests: [],
    notes: null,
    revealedRole: null,
    createdAt: '2026-01-01T00:00:00Z',
    ...extra,
  });
  /** Rodada 1 da Mesa Final: Bia pediu para banir de novo e Dani saiu (com revotação: só a última rodada conta). */
  const firstRound = table({
    id: 'r1',
    banishedPlayerId: dani.id,
    revealedRole: 'FAITHFUL',
    endgameVotes: [choice('a'), choice('b', true), choice('c'), choice('d')],
    votes: [vote('a', 'd'), vote('b', 'c'), vote('c', 'd'), vote('d', 'c'), vote('a', 'd', 2), vote('b', 'd', 2)],
  });
  const atFinal = (roundTables: RoundTableRecord[], phase = 'ENDGAME_ROUND_TABLE', players = [ana, bia, caio, dani]): GameContextValue =>
    ({
      state: { phase, activePlayers: players.filter((p) => p.status === 'ACTIVE') },
      history: { players },
      playersById: new Map(players.map((p) => [p.id, p])),
      today: { missions: [], roundTables, traitorsMeeting: null },
    }) as unknown as GameContextValue;
  const marking = (endgameChoices: Record<string, 'END_GAME' | 'BANISH_AGAIN'>, votes: { voterId: string; targetId: string; round: number }[] = []) => ({
    ...draft,
    votes,
    endgameChoices,
  });

  it('sem nada marcado: os votos da última rodada registrada, com o banido ainda sentado', () => {
    const scene = votesScene(atFinal([firstRound]), draft);
    // só os votos (da revotação): nada de quem escolheu encerrar ou banir de novo
    expect(scene).toEqual({ kind: 'roundTable', players: expect.any(Array), votes: { d: 2 }, ballots: [{ voterId: 'a', targetId: 'd' }, { voterId: 'b', targetId: 'd' }] });
    expect(scene?.kind === 'roundTable' && scene.players.map((p) => [p.id, p.status])).toEqual([
      ['a', 'ACTIVE'],
      ['b', 'ACTIVE'],
      ['c', 'ACTIVE'],
      ['d', 'ACTIVE'],
    ]);
    // A arte principal anuncia o banido da Mesa Final com os votos da última rodada (a revotação).
    expect(storyScene(atFinal([firstRound]), draft)).toEqual({ kind: 'banishment', player: dani, role: 'FAITHFUL', votes: 2, final: true });
  });

  it('com a rodada nova sendo marcada, as artes não mostram mais a rodada passada (nem as escolhas da nova)', () => {
    const game = atFinal([firstRound]);
    const now = marking({ a: 'END_GAME', b: 'BANISH_AGAIN' });
    // Só as escolhas marcadas: a rodada ainda não tem votos; a mesa aparece com quem está nela, sem Dani.
    expect(votesScene(game, now)).toBeNull();
    expect(storyScene(game, now)).toEqual({ kind: 'roundTable', players: [ana, bia, caio], votes: {}, ballots: [] });
    // Os baús abertos na rodada passada também não são mais da rodada atual.
    const withChests = atFinal([{ ...firstRound, chests: [{ id: 'x', chest: 0, playerId: 'd', empty: true }] }]);
    expect(chestsStoryScene(withChests, draft)).toMatchObject({ kind: 'chests', opened: true });
    expect(chestsStoryScene(withChests, now)).toBeNull();

    // Depois das escolhas, os votos do banimento da rodada nova.
    const voting = marking({ a: 'END_GAME', b: 'BANISH_AGAIN', c: 'END_GAME' }, [{ voterId: 'a', targetId: 'b', round: 1 }]);
    const expected = { kind: 'roundTable', players: [ana, bia, caio], votes: { b: 1 }, ballots: [{ voterId: 'a', targetId: 'b' }] };
    expect(votesScene(game, voting)).toEqual(expected);
    expect(storyScene(game, voting)).toEqual(expected);
  });

  it('rodada unânime: quem ficou à mesa, sem o banido nem os votos da rodada anterior', () => {
    const lastRound = table({ id: 'r2', sequence: 2, endgameVotes: [choice('a'), choice('b'), choice('c')] });
    expect(storyScene(atFinal([firstRound, lastRound]), draft)).toEqual({ kind: 'roundTable', players: [ana, bia, caio], votes: {}, ballots: [] });
    expect(votesScene(atFinal([firstRound, lastRound]), draft)).toBeNull();
  });

  it('sem rodada nenhuma ainda: a mesa vazia e nada para "Estilizar votos"', () => {
    expect(votesScene(atFinal([]), draft)).toBeNull();
    expect(storyScene(atFinal([]), draft)).toEqual({ kind: 'roundTable', players: [ana, bia, caio], votes: {}, ballots: [] });
  });

  it('banido(a) sem revelação: a arte não entrega o papel', () => {
    const secret = { ...dani, roleHidden: true };
    const game = atFinal([{ ...firstRound, revealedRole: null }], 'ENDGAME_ROUND_TABLE', [ana, bia, caio, secret]);
    expect(storyScene(game, draft)).toEqual({ kind: 'banishment', player: secret, role: undefined, votes: 2, final: true });
  });

  it('mesa redonda comum: os votos marcados agora ou os da mesa de hoje', () => {
    const regular = table({ id: 'rt', kind: 'REGULAR', banishedPlayerId: dani.id, revealedRole: 'FAITHFUL', votes: [vote('a', 'd'), vote('b', 'd')] });
    const game = atFinal([regular], 'ROUND_TABLE');
    expect(votesScene(game, draft)).toMatchObject({ kind: 'roundTable', votes: { d: 2 } });
    expect(storyScene(game, draft)).toEqual({ kind: 'banishment', player: dani, role: 'FAITHFUL', votes: 2 });
    expect(votesScene(atFinal([], 'ROUND_TABLE'), { ...draft, votes: [{ voterId: 'a', targetId: 'b', round: 1 }] })).toMatchObject({ votes: { b: 1 } });
    expect(votesScene(atFinal([], 'ROUND_TABLE'), draft)).toBeNull();
  });
});
