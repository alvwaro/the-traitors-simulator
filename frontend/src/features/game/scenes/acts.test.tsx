import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALAN, eventsFrom, nameOf, recorded, retell, storyOf, todayOf, type Recorded } from '../../../test/hosted';
import { all, bar, counting, leaving, next, open, passAct, passActs, picture, reduceMotion, scene, watchingScroll } from '../../../test/stage';

const VOTING = 'A votação';
const banishedIn = (s: Recorded) => nameOf(s, todayOf(s).roundTables[0].banishedPlayerId!);
const button = (name: string | RegExp) => screen.queryByRole('button', { name });
/** O que só pode aparecer depois da saída: a linha da narrativa e o resultado da mesa. */
const result = (name: string) => screen.queryByText(`${name} foi banido(a)`, { selector: 'p' });
const narrated = () => screen.queryByText(/foi banido\(a\) e revelou/);

const table = (mode: 'automatic' | 'player', host = ALAN) =>
  recorded(mode, (r) => r.state.phase === 'ROUND_TABLE' && r.state.phaseSimulated && !r.state.player?.need && !r.state.player?.spectator && !!todayOf(r).roundTables[0]?.banishedPlayerId, host);

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('a mesa simulada (sem o modo drama)', () => {
  it.each(['automatic', 'player'] as const)('%s: a votação e a saída vêm antes do resultado, do elenco e do avançar', async (mode) => {
    const snapshot = table(mode);
    snapshot.state.season.drama = false;
    const name = banishedIn(snapshot);
    const votes = storyOf(snapshot).filter((e) => e.kind === 'VOTE').length;
    const { user } = await open(snapshot);

    expect(within(counting()!).getByText(new RegExp(`de ${votes}$`))).toBeInTheDocument();
    // Quem apresenta está à cabeceira da mesa.
    expect(within(picture(VOTING)).getByTitle('Alan Cumming')).toBeInTheDocument();
    expect(screen.queryAllByRole('cell')).toHaveLength(0);
    expect(button('Avançar')).toBeDisabled();
    await user.click(button('Exibir informações')!);
    expect(screen.getByText('O elenco aparece quando a história deste momento terminar.')).toBeInTheDocument();

    await passAct(user);
    // O quadro de votos entra na narrativa, e a cena da saída não deixa ver o resultado antes da hora.
    expect(screen.getAllByRole('cell', { name: '→' })).toHaveLength(votes);
    expect(within(leaving()!).getByRole('heading', { name: `${name} foi banido(a)` })).toBeInTheDocument();
    expect(result(name)).not.toBeInTheDocument();
    expect(narrated()).not.toBeInTheDocument();

    await passAct(user);
    expect(leaving()).not.toBeInTheDocument();
    expect(narrated()).toBeInTheDocument();
    expect(result(name)).toBeInTheDocument();
    expect(button('Avançar')).toBeEnabled();
  });

  it('o termômetro do castelo espera a saída: ele já não mostra quem saiu', async () => {
    const { user } = await open(table('automatic'));
    await user.click(button('Termômetro do castelo')!);
    const waiting = () => screen.queryByText('O termômetro aparece quando a história deste momento terminar.');
    expect(waiting()).toBeInTheDocument();
    await passActs(user);
    expect(waiting()).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Termômetro do castelo' })).toBeInTheDocument();
  });

  it('recarregar a página não repete o que já foi visto', async () => {
    const snapshot = table('automatic');
    const first = await open(snapshot);
    await passAct(first.user);
    first.unmount();

    const second = await open(snapshot);
    expect(counting()).not.toBeInTheDocument();
    expect(leaving()).toBeInTheDocument();
    await passAct(second.user);
    second.unmount();

    await open(snapshot);
    expect(leaving()).not.toBeInTheDocument();
    expect(result(banishedIn(snapshot))).toBeInTheDocument();
  });

  it('com os Baús do Acaso, a saída espera quem ainda está lendo o que eles decidiram', async () => {
    const snapshot = table('automatic');
    retell(snapshot, (story) => {
      const exit = story.findIndex((e) => e.kind === 'REVEAL');
      const chests = eventsFrom(snapshot, [{ kind: 'NARRATION', text: 'O empate persistiu entre {user} e {user1}. A decisão vai para os Baús do Acaso.', playerIds: snapshot.state.activePlayers.slice(0, 2).map((p) => p.id) }]);
      return [...story.slice(0, exit), ...chests, ...story.slice(exit)];
    });
    const { user } = await open(snapshot);
    await passAct(user);
    expect(leaving()).not.toBeInTheDocument();
    expect(screen.getByText(/A decisão vai para os Baús do Acaso/)).toBeInTheDocument();
    const reading = within(bar()!);
    expect(reading.getByText('A mesa já decidiu')).toBeInTheDocument();
    expect(reading.getByRole('button', { name: 'Continuar' })).toHaveFocus();
    await user.click(reading.getByRole('button', { name: 'Continuar' }));
    expect(leaving()).toBeInTheDocument();
  });

  it('com movimento reduzido, cada cena já abre no resultado, e "Continuar" basta', async () => {
    reduceMotion();
    const snapshot = table('automatic');
    const { user } = await open(snapshot);
    expect(button('Revelar tudo')).not.toBeInTheDocument();
    await user.click(within(counting()!).getByRole('button', { name: 'Continuar' }));
    expect(button('Pular')).not.toBeInTheDocument();
    expect(within(leaving()!).getByText(/^(Era um\(a\) (Traidor\(a\)|Fiel))$/)).toBeInTheDocument();
    await user.click(within(leaving()!).getByRole('button', { name: 'Continuar' }));
    expect(result(banishedIn(snapshot))).toBeInTheDocument();
  });
});

describe('a mesa no modo drama', () => {
  it('a tela vai até a votação e, quando ela e a saída acabam, o foco volta para "Próximo"', async () => {
    const snapshot = table('player');
    snapshot.state.season.drama = true;
    const { user } = await open(snapshot);
    await watchingScroll(async (scrollIntoView) => {
      await user.click(all());
      expect(bar()).not.toBeInTheDocument();
      expect(scrollIntoView.mock.contexts).toContain(scene(VOTING));
      await passActs(user);
    });
    expect(next()).toHaveFocus();
    expect(result(banishedIn(snapshot))).not.toBeInTheDocument();
    await user.click(all());
    expect(result(banishedIn(snapshot))).toBeInTheDocument();
  });
});

describe('a reta final', () => {
  it('a mesa não fica sabendo o papel, e cada rodada do fogo também é contada', async () => {
    const snapshot = recorded('automatic', (r) => r.state.phase === 'ENDGAME_ROUND_TABLE' && r.state.phaseSimulated, null);
    const { user } = await open(snapshot);
    const order: string[] = [];
    while (leaving() ?? counting()) {
      if (leaving()) {
        order.push('saída');
        expect(screen.queryByText(/^Era um/)).not.toBeInTheDocument();
        await user.click(button('Pular')!);
        expect(within(leaving()!).getByText('Papel em segredo')).toBeInTheDocument();
        await user.click(button('Continuar')!);
      } else {
        order.push(screen.getByRole('region', { name: /^(A votação|Revotação|O Fogo da Verdade)/ }).getAttribute('aria-label')!.replace(/ entre.*/, ''));
        await passAct(user);
      }
    }
    expect(order).toEqual(['A votação', 'Revotação', 'saída', 'O Fogo da Verdade', 'A votação', 'saída', 'O Fogo da Verdade', 'A votação', 'saída', 'O Fogo da Verdade']);
    expect(scene('A revelação no Fogo da Verdade')).toBeInTheDocument();
  });
});
