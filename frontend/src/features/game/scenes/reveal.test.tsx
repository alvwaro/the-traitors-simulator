import { act, screen, within } from '@testing-library/react';
import { truthLines, truthOpening } from '@traitors/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALAN, eventsFrom, nameOf, recorded, remark, retell, storyOf, type Recorded } from '../../../test/hosted';
import { all, bar, counter, next, open, outOfSight, passActs, picture, scene, subtitle, watchingScroll } from '../../../test/stage';

const FIRE = 'A revelação no Fogo da Verdade';
const opening = /Unanimidade no Fogo da Verdade/;

const endgame = (mode: 'automatic' | 'player') => recorded(mode, (r) => r.state.phase === 'ENDGAME_ROUND_TABLE' && r.state.phaseSimulated, null);
/** As linhas da cena: do fogo que se apaga até quem leva o prêmio. */
const linesOf = (s: Recorded) => {
  const story = storyOf(s);
  return story.slice(story.findIndex((e) => opening.test(e.text)));
};
const person = (s: Recorded, id: string) => picture(FIRE).querySelector<HTMLElement>(`.person [title^="${nameOf(s, id)}"]`)?.closest<HTMLElement>('.person') ?? null;
const flame = () => picture(FIRE).dataset.flame;

beforeEach(() => sessionStorage.clear());

describe('a revelação em volta do fogo', () => {
  it('um de cada vez: o fogo se encolhe e volta na cor do papel de quem se adianta', async () => {
    const snapshot = endgame('automatic');
    const lines = linesOf(snapshot);
    const [ana, bia] = lines.slice(1, 3).map((e) => e.playerIds[0]);
    const { user } = await open(snapshot);
    await passActs(user);

    // Antes de qualquer papel, todos em volta do fogo, e nenhum papel à vista.
    expect(counter()).toBe(`1 de ${lines.length}`);
    expect(subtitle(FIRE)).toHaveTextContent(opening);
    expect(flame()).toBe('amber');
    expect(picture(FIRE)).toHaveClass('lighting');
    expect(picture(FIRE).querySelectorAll('.person')).toHaveLength(2);
    expect(picture(FIRE).querySelector('[data-role]')).not.toBeInTheDocument();

    await user.click(next());
    expect(flame()).toBe('green');
    expect(person(snapshot, ana)).toHaveClass('turn');
    expect(person(snapshot, ana)).toHaveAttribute('data-role', 'FAITHFUL');
    expect(person(snapshot, bia)).toHaveClass('aside');
    expect(person(snapshot, bia)).not.toHaveAttribute('data-role');
    expect(subtitle(FIRE).querySelector('.speech')).toHaveTextContent('“Eu sou Fiel.”');

    // Depois dos finalistas, a fumaça traz quem saiu em segredo: primeiro um Fiel...
    await user.click(next());
    await user.click(next());
    const [known, traitor] = lines.slice(3, 5).map((e) => e.playerIds[0]);
    expect(person(snapshot, known)).toHaveClass('shadow', 'turn');
    expect(person(snapshot, traitor)).toBeNull();
    expect(subtitle(FIRE).querySelector('.speech')).toHaveTextContent(/^Fiel\.$/);
    // ... e depois um Traidor: o fogo verde se apaga e volta vermelho.
    await user.click(next());
    expect(flame()).toBe('red');
    expect(picture(FIRE).dataset.ember).toBe('green');
    expect(person(snapshot, traitor)).toHaveAttribute('data-role', 'TRAITOR');
    expect(scene(FIRE).querySelector('.traitor.truth')).toBeInTheDocument();

    await user.click(all());
    expect(bar()).not.toBeInTheDocument();
    expect(picture(FIRE)).toHaveClass('outcome');
    expect(flame()).toBe('gold');
    expect(screen.getByRole('button', { name: 'Rever as falas' })).toBeInTheDocument();
  });

  it('com um(a) Traidor(a) entre os finalistas, o fogo termina vermelho e quem foi enganado se apaga', async () => {
    const snapshot = endgame('automatic');
    const [ana, bia] = snapshot.state.activePlayers.map((p) => p.id);
    const told = [truthOpening(2), ...truthLines([{ id: ana, role: 'FAITHFUL' }, { id: bia, role: 'TRAITOR' }], [])];
    retell(snapshot, () => eventsFrom(snapshot, told));
    const { user } = await open(snapshot);
    await user.click(all());
    expect(flame()).toBe('red');
    expect(person(snapshot, ana)).toHaveClass('fooled');
    expect(person(snapshot, bia)).not.toHaveClass('fooled');
    expect(subtitle(FIRE)).toHaveTextContent('o prêmio inteiro vai para a torre');
  });
});

describe('a revelação no fim da narrativa (sem o modo drama)', () => {
  it('espera por quem ainda está lendo: a tela não pula até ela, que só vem ao primeiro "Próximo"', async () => {
    await watchingScroll(async (scrollIntoView) => {
      const snapshot = endgame('automatic');
      const { user } = await open(snapshot);
      // Só começa depois da última votação.
      expect(screen.queryByRole('region', { name: FIRE })).not.toBeInTheDocument();
      await passActs(user);
      // As rodadas já estão contadas em cima; a revelação não se repete na narrativa.
      expect(screen.getByText(/A última mesa redonda/, { selector: 'summary span' })).toBeInTheDocument();
      expect(screen.queryByText(/A revelação$/, { selector: 'summary span' })).not.toBeInTheDocument();
      expect(screen.getAllByText(opening)).toHaveLength(1);
      expect(scrollIntoView).not.toHaveBeenCalled();
      // Uma barra só, junto da cena.
      expect(screen.getAllByRole('group', { name: 'Avançar na história' })).toHaveLength(1);
      expect(bar()!.parentElement).toContainElement(scene(FIRE));
      expect(screen.getByRole('button', { name: 'Avançar' })).toBeDisabled();

      await user.click(next());
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView.mock.contexts[0]).toBe(scene(FIRE));
      await user.click(next());
      expect(scrollIntoView).toHaveBeenCalledTimes(1);

      await user.click(all());
      expect(screen.getByRole('button', { name: 'Avançar' })).toBeEnabled();
    });
  });

  it('o fogo só acende quando a cena chega à tela', async () => {
    await outOfSight(async (appear) => {
      const { user } = await open(endgame('automatic'));
      await passActs(user);
      expect(scene(FIRE)).toHaveClass('waiting');
      act(appear);
      expect(scene(FIRE)).not.toHaveClass('waiting');
    });
  });
});

describe('a revelação no modo drama', () => {
  it('"Mostrar tudo" para em cada votação, em cada saída e na primeira linha da cena: ninguém as perde', async () => {
    const snapshot = endgame('player');
    snapshot.state.season.drama = true;
    const { user } = await open(snapshot);
    const total = Number(counter()!.replace('1 de ', ''));
    const from = total - linesOf(snapshot).length;
    const revealing = () => screen.queryByRole('region', { name: FIRE });
    expect(revealing()).not.toBeInTheDocument();

    await watchingScroll(async (scrollIntoView) => {
      let stops = 0;
      for (; !revealing(); stops++) {
        await user.click(all());
        await passActs(user);
      }
      // A mesa do dia; duas vezes, as escolhas no fogo e a mesa que elas pediram; e o fogo que encerra o jogo.
      expect(stops).toBe(6);
      expect(counter()).toBe(`${from + 1} de ${total}`);
      expect(subtitle(FIRE)).toHaveTextContent(opening);
      expect(scrollIntoView.mock.contexts).toContain(scene(FIRE));
    });
    await user.click(all());
    expect(bar()).not.toBeInTheDocument();
    expect(picture(FIRE)).toHaveClass('outcome');
  });
});

describe('a revelação na tela da final', () => {
  it('temporada simulada: dá para ver a cena de novo, desde o começo', async () => {
    const snapshot = recorded('automatic', (r) => r.label === 'final', null);
    const { user } = await open(snapshot);
    expect(screen.queryByRole('region', { name: FIRE })).not.toBeInTheDocument();
    await watchingScroll(async (scrollIntoView) => {
      await user.click(screen.getByRole('button', { name: 'Ver a revelação no Fogo da Verdade' }));
      expect(scrollIntoView.mock.contexts).toContain(scene(FIRE));
    });
    expect(counter()).toBe('1 de 7');
    await user.click(next());
    expect(flame()).toBe('green');
    await user.click(all());
    expect(bar()).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rever as falas' }));
    expect(within(scene(FIRE)).getByText(opening)).toBeInTheDocument();
  });

  it('temporada manual: a cena abre a final, e quem venceu só aparece depois dela', async () => {
    const snapshot = recorded('manual', (r) => r.label === 'final', ALAN);
    const people = snapshot.state.activePlayers.length;
    const { user } = await open(snapshot);
    // A abertura, o veredito, um papel por finalista, quem levou o prêmio e a despedida.
    expect(counter()).toBe(`1 de ${people + 4}`);
    expect(screen.queryByText(/Prêmio total/)).not.toBeInTheDocument();
    await user.click(next());
    expect(within(picture(FIRE)).getByTitle('Alan Cumming')).toBeInTheDocument();
    expect(subtitle(FIRE)).toHaveTextContent(remark(snapshot, 'VERDICT').text.match(/"([^".!?]+)/)![1]);
    await user.click(all());
    expect(picture(FIRE).querySelectorAll('[data-role]')).toHaveLength(people);
    expect(screen.getByText(/Prêmio total/)).toBeInTheDocument();
    // A cena já está em cima: não há outra para ver.
    expect(screen.queryByRole('button', { name: /^Ver a revelação/ })).not.toBeInTheDocument();
  });

  it('temporada manual sem apresentador(a): a cena é a mesma, só com a narração', async () => {
    const snapshot = recorded('manual', (r) => r.label === 'final', null);
    const { user } = await open(snapshot);
    expect(counter()).toBe(`1 de ${snapshot.state.activePlayers.length + 2}`);
    await user.click(next());
    expect(picture(FIRE).querySelectorAll('[data-role]')).toHaveLength(1);
    expect(picture(FIRE).querySelector('.presenter')).not.toBeInTheDocument();
  });
});
