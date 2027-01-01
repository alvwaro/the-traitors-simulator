import { describe, expect, it } from 'vitest';
import { burn, told, vote } from '../test/table';
import { ballotsOf, ballotTitle, gatherBallots, leadersIn, scoresOf } from './ballots';
import type { EndgameVote, Vote } from './models';

const SEATED = ['Ana', 'Bia', 'Caio', 'Davi'];
const nameOf = (id: string) => id;
/** Só as rodadas de votos da história. */
const ballotsIn = (story: Parameters<typeof gatherBallots>[0]) => gatherBallots(story).flatMap(({ ballot }) => ballot ?? []);

describe('o placar de uma rodada', () => {
  it('põe os nomes na ordem em que foram aparecendo, e a frente é de quem tem mais votos', () => {
    const votes = ballotsIn([vote('Ana', 'Caio'), vote('Bia', 'Ana'), vote('Caio', 'Ana')])[0].votes;
    expect(scoresOf(votes)).toEqual([
      { playerId: 'Caio', votes: 1 },
      { playerId: 'Ana', votes: 2 },
    ]);
    expect(leadersIn(votes)).toEqual(['Ana']);
    expect(leadersIn(votes.slice(0, 2))).toEqual(['Caio', 'Ana']);
    expect(leadersIn([])).toEqual([]);
  });
});

describe('as rodadas na narrativa', () => {
  const opening = told('NARRATION', 'Hora de votar.');
  const comment = told('BETRAYAL', '{user} votou no(a) aliado(a) {user1}.', 'Bia', 'Caio');
  const tie = told('NARRATION', 'Empate entre {user} e {user1}.', 'Ana', 'Caio');

  it('cada rodada é um pedaço só, com os comentários entre os votos; o resto fica onde estava', () => {
    const story = [opening, vote('Ana', 'Caio'), vote('Bia', 'Caio'), comment, vote('Caio', 'Ana'), tie];
    const pieces = gatherBallots(story);
    expect(pieces.map((p) => p.event ?? 'rodada')).toEqual([opening, 'rodada', tie]);
    expect(pieces[1].ballot).toMatchObject({ from: 1, to: 5, notes: [comment], seatedIds: ['Ana', 'Bia', 'Caio'], tiedIds: [], revoted: false });
    expect(pieces[1].ballot!.votes.map((v) => `${v.voterId}→${v.targetId}`)).toEqual(['Ana→Caio', 'Bia→Caio', 'Caio→Ana']);
  });

  it('depois do empate, a revotação é só entre os empatados, que continuam à mesa sem votar', () => {
    const firstRound = [vote('Ana', 'Caio'), vote('Bia', 'Ana'), vote('Caio', 'Ana'), vote('Davi', 'Caio')];
    const [tied, revote] = ballotsIn([...firstRound, tie, vote('Bia', 'Caio'), vote('Davi', 'Caio')]);
    expect(tied).toMatchObject({ revoted: true, tiedIds: [] });
    expect(revote).toMatchObject({ revoted: false, tiedIds: ['Caio', 'Ana'], seatedIds: ['Ana', 'Bia', 'Caio', 'Davi'] });
    expect(revote.votes.map((v) => v.voterId)).toEqual(['Bia', 'Davi']);
    expect(ballotTitle(tied, nameOf)).toBe('Primeira votação');
    expect(ballotTitle(revote, nameOf)).toBe('Revotação entre Caio e Ana');
  });

  it('as escolhas no fogo são outra conta: não têm alvo, e a mesa que vem depois não é revotação', () => {
    const [fire, table] = ballotsIn([burn('Ana', true), burn('Bia', false), burn('Caio', true), vote('Ana', 'Caio'), vote('Bia', 'Caio'), vote('Caio', 'Ana')]);
    expect(fire.votes.map(({ voterId, targetId, choice }) => [voterId, targetId, choice])).toEqual([
      ['Ana', undefined, 'END_GAME'],
      ['Bia', undefined, 'BANISH_AGAIN'],
      ['Caio', undefined, 'END_GAME'],
    ]);
    expect(ballotTitle(fire, nameOf)).toBe('Escolhas no fogo');
    expect(table).toMatchObject({ tiedIds: [], seatedIds: ['Ana', 'Bia', 'Caio'] });
    expect(ballotTitle(table, nameOf)).toBe('Votos');
  });
});

describe('as rodadas de uma mesa registrada à mão', () => {
  const cast = (round: number, voterId: string, targetId: string): Vote => ({ id: `${round}-${voterId}`, voterId, targetId, round });

  it('os votos e cada revotação, com quem estava à mesa', () => {
    const votes = [cast(2, 'Bia', 'Caio'), cast(1, 'Ana', 'Caio'), cast(1, 'Bia', 'Ana'), cast(1, 'Caio', 'Ana'), cast(1, 'Davi', 'Caio'), cast(2, 'Davi', 'Caio')];
    const [first, second, ...others] = ballotsOf({ votes, endgameVotes: [] }, SEATED);
    expect(others).toEqual([]);
    expect(first).toMatchObject({ seatedIds: SEATED, tiedIds: [], revoted: true });
    expect(first.votes.map((v) => v.voterId)).toEqual(['Ana', 'Bia', 'Caio', 'Davi']);
    expect(second).toMatchObject({ seatedIds: SEATED, tiedIds: ['Caio', 'Ana'], revoted: false });
    expect(second.votes).toEqual([
      { id: '2-Bia', voterId: 'Bia', targetId: 'Caio' },
      { id: '2-Davi', voterId: 'Davi', targetId: 'Caio' },
    ]);
  });

  it('na final, as escolhas no fogo vêm antes; sem votos anotados, não há rodada', () => {
    const endgameVotes: EndgameVote[] = [{ id: 'f1', voterId: 'Ana', choice: 'BANISH_AGAIN' }];
    const [fire, table] = ballotsOf({ votes: [cast(1, 'Ana', 'Caio')], endgameVotes }, SEATED);
    expect(fire).toEqual({ votes: [{ id: 'f1', voterId: 'Ana', choice: 'BANISH_AGAIN' }], seatedIds: SEATED, tiedIds: [], revoted: false });
    expect(table.votes).toHaveLength(1);
    expect(ballotsOf({ votes: [], endgameVotes: [] }, SEATED)).toEqual([]);
  });
});
