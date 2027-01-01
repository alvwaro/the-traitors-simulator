import { describe, expect, it } from 'vitest';
import type { Ballot, CastVote } from '../../../domain/ballots';
import { countAt, countCaption, countTitle, slateOf, waitsOf } from './count';

const nameOf = (id: string) => id;
const on = (voterId: string, targetId: string): CastVote => ({ id: voterId, voterId, targetId });
const burns = (voterId: string, choice: CastVote['choice']): CastVote => ({ id: voterId, voterId, choice });
const ballot = (votes: CastVote[], tiedIds: string[] = []): Ballot => ({ votes, seatedIds: [], tiedIds, revoted: false });

/** O que a legenda e a lousa dizem em cada passo da contagem. */
const tellingOf = (round: Ballot) =>
  [...waitsOf(round.votes), 0].map((_, step) => {
    const count = countAt(round.votes, step);
    const slate = slateOf(count, nameOf);
    return [count.told.length, countCaption(round, count, nameOf), slate && [slate.text, slate.detail].filter(Boolean).join(': ')];
  });

describe('a contagem dos votos', () => {
  it('cada voto são três passos: quem vota se levanta, a lousa vira e só então a mesa lê o nome', () => {
    const round = ballot([on('Ana', 'Caio'), on('Bia', 'Caio'), on('Caio', 'Ana')]);
    expect(countTitle(round, nameOf)).toBe('A votação');
    expect(tellingOf(round)).toEqual([
      [0, 'Um a um, os nomes são escritos e revelados.', null],
      [0, 'Ana votou em...', null],
      [0, 'Ana votou em...', 'Caio'],
      [1, 'Ana votou em Caio.', 'Caio'],
      [1, 'Bia votou em...', null],
      [1, 'Bia votou em...', 'Caio'],
      [2, 'Bia votou em Caio.', 'Caio'],
      [2, 'Caio votou em...', null],
      [2, 'Caio votou em...', 'Ana'],
      [3, 'Caio votou em Ana.', 'Ana'],
      [3, 'Mais votado(a): Caio, com 2 votos.', 'Caio: 2 votos'],
    ]);
  });

  it('todos os votos têm o mesmo ritmo', () => {
    const [, ...votes] = waitsOf([on('Ana', 'Caio'), on('Bia', 'Caio')]);
    expect(votes).toHaveLength(6);
    expect(votes.slice(3)).toEqual(votes.slice(0, 3));
  });

  it('o empate só é anunciado no fim, e a revotação diz entre quem é', () => {
    const tied = ballot([on('Ana', 'Caio'), on('Caio', 'Ana')]);
    expect(countTitle(tied, nameOf)).toBe('A votação');
    expect(tellingOf(tied).at(-1)).toEqual([2, 'Empate entre Caio e Ana, com 1 voto cada.', 'Empate: 1 voto cada']);

    const again = ballot([on('Bia', 'Caio')], ['Caio', 'Ana']);
    expect(countTitle(again, nameOf)).toBe('Revotação entre Caio e Ana');
    expect(tellingOf(again)[0]).toEqual([0, 'Nova votação: agora só Caio e Ana podem receber votos.', null]);
    expect(tellingOf(again).at(-1)).toEqual([1, 'Mais votado(a): Caio, com 1 voto.', 'Caio: 1 voto']);
  });

  it('no Fogo da Verdade, cada um joga a sua escolha, e o jogo só acaba com todos de acordo', () => {
    const split = ballot([burns('Ana', 'END_GAME'), burns('Bia', 'BANISH_AGAIN')]);
    expect(countTitle(split, nameOf)).toBe('O Fogo da Verdade');
    expect(tellingOf(split)).toEqual([
      [0, 'Para encerrar o jogo, todos precisam concordar.', null],
      [0, 'Ana jogou no fogo...', null],
      [0, 'Ana jogou no fogo...', 'encerrar o jogo'],
      [1, 'Ana jogou no fogo: encerrar o jogo.', 'encerrar o jogo'],
      [1, 'Bia jogou no fogo...', null],
      [1, 'Bia jogou no fogo...', 'banir mais alguém'],
      [2, 'Bia jogou no fogo: banir mais alguém.', 'banir mais alguém'],
      [2, 'Sem unanimidade: alguém ainda vai deixar a mesa.', 'Sem unanimidade'],
    ]);
    const agreed = ballot([burns('Ana', 'END_GAME'), burns('Bia', 'END_GAME')]);
    expect(tellingOf(agreed).at(-1)).toEqual([2, 'Unanimidade: todos querem encerrar o jogo.', 'Unanimidade']);
  });
});
