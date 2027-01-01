import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gatherBallots } from '../../../domain/ballots';
import type { SimulationEventRecord } from '../../../domain/models';
import { counting, outOfSight, picture, reduceMotion, scene, timeline, wait, watchingScroll } from '../../../test/stage';
import { burn, renderAtTable, vote } from '../../../test/table';
import { AFTER_NAME, BEFORE_NAME, BEFORE_VOTES, TURNING } from './timing';
import { VoteStage } from './VoteStage';

/** Até a mesa ler o primeiro nome, e de um nome até o seguinte. */
const FIRST_NAME = BEFORE_VOTES + BEFORE_NAME + TURNING;
const NEXT_NAME = AFTER_NAME + BEFORE_NAME + TURNING;

/** Caio abre na frente, Ana empata e passa, Davi empata de novo, e o último voto decide. */
const ROUND = [vote('Ana', 'Caio'), vote('Bia', 'Ana'), vote('Caio', 'Ana'), vote('Davi', 'Caio'), vote('Eva', 'Caio')];
const TIED = ROUND.slice(0, 4);

const ANY = /^(A votação|Revotação|O Fogo da Verdade)/;
const caption = () => scene(ANY).querySelector('.speech')!.textContent;
const button = (name: string) => within(counting()!).queryByRole('button', { name });
/** O placar: o nome, os votos e o destaque de cada um. */
const scores = () =>
  within(screen.getByRole('list', { name: 'Placar' }))
    .queryAllByRole('listitem')
    .map((item) => [item.querySelector('.name')!.firstChild!.textContent, item.querySelector('strong')!.textContent, item.querySelector('small')?.textContent ?? '']);
const seat = (name: string) => picture(ANY).querySelector(`.seat [title="${name}"]`)!.closest<HTMLElement>('.seat')!;
/** Quem está de pé no centro da mesa, e o que a lousa mostra. */
const centre = () => ({
  standing: [...picture(ANY).querySelectorAll('.person [title]')].map((p) => p.getAttribute('title')),
  slate: picture(ANY).querySelector('.slate.turned')?.textContent ?? null,
});

/** A última rodada de votos desta história, no palco. */
function stage(story: readonly SimulationEventRecord[], cued = false) {
  const onDone = vi.fn();
  const ballot = gatherBallots(story).findLast((piece) => piece.ballot)!.ballot!;
  renderAtTable(<VoteStage ballot={ballot} cued={cued} onDone={onDone} />);
  return onDone;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a votação, voto a voto', () => {
  it('os votos saem na ordem em que a mesa votou, um nome a cada 2 s', () => {
    stage(ROUND);
    expect(timeline(caption, 15)).toEqual([
      [0, 'Um a um, os nomes são escritos e revelados.'],
      [2, 'Ana votou em...'],
      [3.2, 'Ana votou em Caio.'],
      [4, 'Bia votou em...'],
      [5.2, 'Bia votou em Ana.'],
      [6, 'Caio votou em...'],
      [7.2, 'Caio votou em Ana.'],
      [8, 'Davi votou em...'],
      [9.2, 'Davi votou em Caio.'],
      [10, 'Eva votou em...'],
      [11.2, 'Eva votou em Caio.'],
      [12, 'Mais votado(a): Caio, com 3 votos.'],
    ]);
  });

  it('quem vota se levanta com a lousa virada para si; depois da pausa ela vira, e só então a legenda e o placar mudam', () => {
    stage(ROUND);
    expect(centre()).toEqual({ standing: [], slate: null });
    wait(BEFORE_VOTES);
    expect(centre()).toEqual({ standing: ['Ana'], slate: null });
    expect(seat('Ana')).toHaveClass('empty');
    // Durante o suspense, nem o placar nem a lousa (mesmo de costas) sabem em quem foi.
    expect(scores()).toEqual([]);
    expect(picture(ANY).querySelector('.slate')).toHaveTextContent('');
    wait(BEFORE_NAME);
    expect(centre()).toEqual({ standing: ['Ana'], slate: 'Caio' });
    // A lousa ainda está virando: nada mais na tela se adianta a ela.
    expect(caption()).toBe('Ana votou em...');
    expect(scores()).toEqual([]);
    expect(seat('Caio')).not.toHaveClass('hit');
    wait(TURNING);
    expect(caption()).toBe('Ana votou em Caio.');
    expect(scores()).toEqual([['Caio', '1 voto', 'na frente']]);
    expect(seat('Caio')).toHaveClass('hit');
    wait(AFTER_NAME);
    expect(centre()).toEqual({ standing: ['Bia'], slate: null });
    expect(seat('Caio')).not.toHaveClass('hit');
  });

  it('o placar sobe a cada voto, e destaca quem passa à frente e cada empate', () => {
    stage(ROUND);
    wait(FIRST_NAME);
    expect(scores()).toEqual([['Caio', '1 voto', 'na frente']]);
    expect(seat('Caio')).toHaveClass('leading');
    expect(seat('Caio').querySelector('.received')).toHaveTextContent('1');
    wait(NEXT_NAME);
    expect(scores()).toEqual([['Caio', '1 voto', 'empate'], ['Ana', '1 voto', 'empate']]);
    for (const name of ['Ana', 'Caio']) expect(seat(name)).toHaveClass('tied');
    wait(NEXT_NAME);
    expect(scores()).toEqual([['Caio', '1 voto', ''], ['Ana', '2 votos', 'na frente']]);
    expect(seat('Ana')).toHaveClass('leading');
    expect(seat('Caio')).not.toHaveClass('leading', 'tied');
    wait(NEXT_NAME);
    expect(scores()).toEqual([['Caio', '2 votos', 'empate'], ['Ana', '2 votos', 'empate']]);
    wait(NEXT_NAME);
    expect(scores()).toEqual([['Caio', '3 votos', 'na frente'], ['Ana', '2 votos', '']]);
    expect(within(counting()!).getByText('5 de 5')).toBeInTheDocument();

    // No fim, quem recebeu mais votos vai para o centro.
    wait(AFTER_NAME);
    expect(scores()[0]).toEqual(['Caio', '3 votos', 'mais votado(a)']);
    expect(centre()).toEqual({ standing: ['Caio'], slate: 'Caio3 votos' });
  });

  it('no empate, os dois vão para o centro, e a lousa diz com quantos votos cada um', () => {
    stage(TIED);
    fireEvent.click(button('Revelar tudo')!);
    expect(caption()).toBe('Empate entre Caio e Ana, com 2 votos cada.');
    expect(centre()).toEqual({ standing: ['Caio', 'Ana'], slate: 'Empate2 votos cada' });
  });

  it('a revotação repete a cena: o título diz entre quem é, e os empatados já começam no placar', () => {
    stage([...TIED, vote('Bia', 'Caio'), vote('Davi', 'Caio')]);
    expect(scene('Revotação entre Caio e Ana')).toBeInTheDocument();
    expect(scores()).toEqual([['Caio', '0 votos', ''], ['Ana', '0 votos', '']]);
    for (const name of ['Bia', 'Davi']) expect(seat(name)).toHaveClass('outside');
    for (const name of ['Ana', 'Caio']) expect(seat(name)).not.toHaveClass('outside');
    expect(timeline(caption, 8).map(([, said]) => said)).toEqual([
      'Nova votação: agora só Caio e Ana podem receber votos.',
      'Bia votou em...',
      'Bia votou em Caio.',
      'Davi votou em...',
      'Davi votou em Caio.',
      'Mais votado(a): Caio, com 2 votos.',
    ]);
    expect(scores()).toEqual([['Caio', '2 votos', 'mais votado(a)'], ['Ana', '0 votos', '']]);
  });

  it('no Fogo da Verdade ninguém recebe voto: o placar conta as escolhas', () => {
    stage([burn('Ana', true), burn('Bia', false)]);
    expect(scene('O Fogo da Verdade')).toBeInTheDocument();
    expect(scores()).toEqual([['encerrar o jogo', '0 votos', ''], ['banir mais alguém', '0 votos', '']]);
    wait(FIRST_NAME);
    expect(centre()).toEqual({ standing: ['Ana'], slate: 'encerrar o jogo' });
    wait(NEXT_NAME);
    expect(scores().map(([, votes, note]) => [votes, note])).toEqual([['1 voto', ''], ['1 voto', 'basta um']]);
    wait(AFTER_NAME);
    expect(centre()).toEqual({ standing: [], slate: 'Sem unanimidade' });
  });

  it('com todos de acordo no fogo, o placar anuncia a unanimidade', () => {
    stage([burn('Ana', true), burn('Bia', true)]);
    fireEvent.click(button('Revelar tudo')!);
    expect(caption()).toBe('Unanimidade: todos querem encerrar o jogo.');
    expect(scores()[0].slice(1)).toEqual(['2 votos', 'unanimidade']);
  });
});

describe('como a votação anda e termina', () => {
  it('"Revelar tudo" vai direto ao resultado; "Continuar" só vale no fim, e já com o foco', () => {
    const onDone = stage(ROUND);
    expect(button('Continuar')).toBeDisabled();
    wait(FIRST_NAME);
    fireEvent.click(button('Revelar tudo')!);
    expect(caption()).toBe('Mais votado(a): Caio, com 3 votos.');
    expect(within(counting()!).getByText('5 de 5')).toBeInTheDocument();
    expect(button('Revelar tudo')).not.toBeInTheDocument();
    expect(button('Continuar')).toHaveFocus();
    // Nada mais se mexe: o resultado espera por quem está lendo.
    expect(timeline(caption, 5)).toHaveLength(1);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(button('Continuar')!);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('com movimento reduzido, a cena já abre no resultado', () => {
    reduceMotion();
    stage(ROUND);
    expect(caption()).toBe('Mais votado(a): Caio, com 3 votos.');
    expect(scores()).toEqual([['Caio', '3 votos', 'mais votado(a)'], ['Ana', '2 votos', '']]);
    expect(button('Revelar tudo')).not.toBeInTheDocument();
    expect(button('Continuar')).toHaveFocus();
  });

  it('a contagem só começa quando a mesa aparece na tela', async () => {
    await outOfSight(async (appear) => {
      stage(ROUND);
      wait(10);
      expect(scene('A votação')).toHaveClass('waiting');
      expect(caption()).toBe('Um a um, os nomes são escritos e revelados.');
      act(appear);
      expect(scene('A votação')).not.toHaveClass('waiting');
      wait(FIRST_NAME);
      expect(caption()).toBe('Ana votou em Caio.');
    });
  });

  it('a tela só vai até a mesa quando foi você quem começou a votação', async () => {
    await watchingScroll(async (scrollIntoView) => {
      stage(ROUND);
      expect(scrollIntoView).not.toHaveBeenCalled();
      cleanup();
      stage(ROUND, true);
      expect(scrollIntoView.mock.contexts).toEqual([scene('A votação')]);
    });
  });

  it('quem está em outra parte da página não perde o foco quando os votos acabam', () => {
    const elsewhere = document.body.appendChild(document.createElement('input'));
    stage(ROUND);
    elsewhere.focus();
    wait(BEFORE_VOTES + ROUND.length * NEXT_NAME);
    expect(button('Continuar')).toBeEnabled();
    expect(elsewhere).toHaveFocus();
    elsewhere.remove();
  });

  it('o leitor de tela ouve cada voto uma vez, inteiro: o desenho e a frase pela metade não existem para ele', () => {
    stage(ROUND);
    expect(picture(ANY)).toHaveAttribute('aria-hidden', 'true');
    const spoken = scene('A votação').querySelector('.speech')!;
    expect(spoken).toHaveAttribute('aria-live', 'polite');
    wait(BEFORE_VOTES);
    expect(spoken.querySelector('[aria-hidden="true"]')).toHaveTextContent('Ana votou em...');
    wait(BEFORE_NAME + TURNING);
    expect(spoken.querySelector('[aria-hidden]')).not.toBeInTheDocument();
    expect(spoken).toHaveTextContent('Ana votou em Caio.');
  });
});
