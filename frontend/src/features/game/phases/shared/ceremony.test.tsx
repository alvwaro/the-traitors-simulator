import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EndgameVote, RoundTableRecord, Vote } from '../../../../domain/models';
import { counting, leaving, scene, wait } from '../../../../test/stage';
import { PEOPLE, renderAtTable } from '../../../../test/table';
import { TableCeremony } from './TableCeremony';

const CAIO = PEOPLE.find((p) => p.name === 'Caio')!;
const cast = (round: number, voterId: string, targetId: string): Vote => ({ id: `${round}-${voterId}`, round, voterId, targetId });
const burns = (voterId: string, choice: EndgameVote['choice']): EndgameVote => ({ id: voterId, voterId, choice });
/** Ana e Caio empatam, e a revotação empata de novo. */
const TIED = [cast(1, 'Ana', 'Caio'), cast(1, 'Caio', 'Ana'), cast(2, 'Bia', 'Caio'), cast(2, 'Davi', 'Ana')];

/** Uma mesa registrada à mão, contada pela tela. */
function register(record: Partial<RoundTableRecord>, banished = true) {
  const onDone = vi.fn();
  const saved = { votes: [], endgameVotes: [], chests: [], revealedRole: 'TRAITOR', ...record } as unknown as RoundTableRecord;
  renderAtTable(<TableCeremony record={saved} seatedIds={PEOPLE.map((p) => p.id)} banished={banished ? CAIO : undefined} onDone={onDone} />);
  return onDone;
}
/** Vê de uma vez a rodada de votos ou a saída de agora. */
function see() {
  const part = within((leaving() ?? counting())!);
  fireEvent.click(part.getByRole('button', { name: /^(Revelar tudo|Pular)$/ }));
  fireEvent.click(part.getByRole('button', { name: 'Continuar' }));
}
const chests = () => screen.queryByText(/^Os Baús do Acaso/);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('a mesa registrada à mão', () => {
  it('é contada inteira: a votação, a revotação, os baús se abrindo um a um e a saída', () => {
    const onDone = register({
      votes: TIED,
      chests: [
        { id: 'b1', chest: 0, playerId: 'Ana', empty: false },
        { id: 'b2', chest: 1, playerId: 'Caio', empty: true },
      ],
    });
    expect(scene('A votação')).toBeInTheDocument();
    see();
    // A segunda rodada começa do zero, e não do fim da primeira.
    expect(scene('Revotação entre Caio e Ana')).toBeInTheDocument();
    expect(within(counting()!).getByText('0 de 2')).toBeInTheDocument();
    see();
    expect(chests()).toHaveTextContent('Os Baús do Acaso estão sendo abertos...');
    expect(leaving()).not.toBeInTheDocument();
    wait(3);
    expect(within(leaving()!).getByRole('heading', { name: 'Caio foi banido(a)' })).toBeInTheDocument();
    wait(10);
    expect(within(leaving()!).getByText('Era um(a) Traidor(a)')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(within(leaving()!).getByRole('button', { name: 'Continuar' }));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('sem votos anotados, só a saída; sem revelação, o papel continua em segredo', () => {
    register({ revealedRole: null });
    expect(counting()).not.toBeInTheDocument();
    wait(10);
    expect(within(leaving()!).getByText('Papel em segredo')).toBeInTheDocument();
  });

  it('na final, o fogo vem antes; se todos querem encerrar, ninguém sai', () => {
    const everyone = PEOPLE.map((p) => burns(p.id, 'END_GAME'));
    const onDone = register({ endgameVotes: everyone, revealedRole: null }, false);
    expect(scene('O Fogo da Verdade')).toBeInTheDocument();
    see();
    expect(leaving()).not.toBeInTheDocument();
    expect(onDone).toHaveBeenCalledOnce();
  });
});
