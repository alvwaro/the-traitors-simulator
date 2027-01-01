import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Player, SimulationEventRecord } from '../../../domain/models';
import { EventFeed } from './EventFeed';

const people = ['Ana', 'Bia', 'Caio', 'Davi', 'Eva'].map((name) => ({ id: name, name, imageUrl: null, status: 'ACTIVE' }) as unknown as Player);
const byId = new Map(people.map((p) => [p.id, p]));

let sequence = 0;
const event = (kind: string, text: string, ...playerIds: string[]) =>
  ({ id: `e${++sequence}`, dayId: 'd', phase: 'ROUND_TABLE', sequence, kind, tone: null, text, playerIds, isPrivate: false }) as unknown as SimulationEventRecord;
const vote = (voter: string, target: string) => event('VOTE', '{user} votou em {user1}.', voter, target);

/** Os quadros de votos da tela, de cima para baixo. */
function boards(events: SimulationEventRecord[]) {
  render(<EventFeed events={events} playersById={byId} />);
  return screen.getAllByRole('heading', { level: 4 }).map((heading) => {
    const board = heading.parentElement!;
    return {
      title: heading.textContent,
      score: [...board.querySelectorAll('.tallyItem')].map((item) => item.textContent),
      votes: [...board.querySelectorAll('tbody tr')].map((row) => [...row.querySelectorAll('strong')].map((name) => name.textContent).join(' → ')),
    };
  });
}

const firstRound = () => [
  vote('Ana', 'Caio'),
  vote('Bia', 'Davi'),
  event('BETRAYAL', '{user} votou no(a) aliado(a) {user1}.', 'Bia', 'Davi'),
  vote('Caio', 'Davi'),
  vote('Davi', 'Caio'),
  vote('Eva', 'Bia'),
];

describe('o quadro "Quem votou → Em quem"', () => {
  it('sem empate: um quadro só, com o placar da rodada inteira, mesmo com comentários entre os votos', () => {
    expect(boards(firstRound())).toEqual([
      { title: 'Votos', score: ['Caio 2', 'Davi 2', 'Bia 1'], votes: ['Ana → Caio', 'Bia → Davi', 'Caio → Davi', 'Davi → Caio', 'Eva → Bia'] },
    ]);
    expect(screen.getAllByText(/votou no\(a\) aliado\(a\)/)).toHaveLength(1);
  });

  it('com empate: cada quadro diz a sua rodada, e a revotação não se mistura com a primeira', () => {
    const shown = boards([
      ...firstRound(),
      event('ALLIANCE', '{user} e {user1} votaram juntos em {user2}, como tinham combinado.', 'Ana', 'Davi', 'Caio'),
      event('NARRATION', 'Empate entre {user} e {user1}.', 'Caio', 'Davi'),
      vote('Ana', 'Caio'),
      vote('Bia', 'Davi'),
      vote('Eva', 'Caio'),
    ]);
    expect(shown.map((b) => b.title)).toEqual(['Primeira votação', 'Revotação entre Caio e Davi']);
    expect(shown[0].score).toEqual(['Caio 2', 'Davi 2', 'Bia 1']);
    expect(shown[1]).toMatchObject({ score: ['Caio 2', 'Davi 1'], votes: ['Ana → Caio', 'Bia → Davi', 'Eva → Caio'] });
  });

  it('na final, votar depois das escolhas no fogo não é revotação', () => {
    const choice = (id: string) => event('VOTE', '{user} jogou no fogo: banir de novo.', id);
    const shown = boards([choice('Ana'), choice('Bia'), choice('Caio'), vote('Ana', 'Caio'), vote('Bia', 'Caio'), vote('Caio', 'Ana')]);
    expect(shown.map((b) => b.title)).toEqual(['Escolhas no fogo', 'Votos']);
    expect(shown[0].score).toEqual([]);
  });
});
