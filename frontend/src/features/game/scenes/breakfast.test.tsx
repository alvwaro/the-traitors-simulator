import { act, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALAN, breakfast, eventsFrom, nameOf, recorded, remark, retell, storyOf, type Recorded } from '../../../test/hosted';
import { all, bar, counter, next, open, outOfSight, picture, scene, subtitle } from '../../../test/stage';

const HALL = 'A entrada no café da manhã';

const guests = () => [...picture(HALL).querySelectorAll<HTMLElement>('.guest:not(.ghost)')];
const walking = () => guests().filter((g) => g.classList.contains('walking')).length;
const guest = (s: Recorded, id: string) => within(picture(HALL)).getByTitle(nameOf(s, id)).closest('.guest');
/** O que a porta está fazendo (fechada, ela não se mexe). */
const door = (move: 'passing' | 'waiting' | 'closing' | 'presenting') => picture(HALL).querySelector(`g.${move}`);
const over = () => screen.queryByRole('button', { name: 'Rever as falas' });
/** O número da linha (contando a partir de 1) em que isto é contado. */
const stepOf = (s: Recorded, start: string) => storyOf(s).findIndex((e) => e.text.startsWith(start)) + 1;
const closes = 'A porta não abre mais';

beforeEach(() => sessionStorage.clear());

describe('a entrada no café, no modo drama', () => {
  it('a porta se abre para um grupo de cada vez, e quem já entrou fica no lugar', async () => {
    const snapshot = breakfast('player', { drama: true });
    const story = storyOf(snapshot);
    const { user } = await open(snapshot);
    expect(counter()).toBe(`1 de ${story.length}`);
    expect(subtitle(HALL)).toHaveTextContent('O café da manhã é servido.');
    expect(guests()).toHaveLength(0);
    expect(door('passing')).not.toBeInTheDocument();

    let seated = 0;
    for (const arriving of [story[1], story[2]]) {
      await user.click(next());
      expect(door('passing')).toBeInTheDocument();
      // Quem chega agora atravessa o salão; quem veio antes já se sentou.
      expect(walking()).toBe(arriving.playerIds.length);
      seated += arriving.playerIds.length;
      expect(guests()).toHaveLength(seated);
      for (const id of arriving.playerIds) expect(subtitle(HALL)).toHaveTextContent(nameOf(snapshot, id));
    }
  });

  it('a angústia de quem espera e a de quem finge aparecem na mesa, e só quem sabe do segredo vê a segunda', async () => {
    const snapshot = breakfast('player', { drama: true });
    const story = storyOf(snapshot);
    const feigning = story.findIndex((e) => e.kind === 'SECRET');
    const worried = story.findIndex((e) => e.tone === 'EMOTION');
    const { user } = await open(snapshot);
    for (let i = 0; i < feigning; i++) await user.click(next());
    // Você também é Traidor(a): sabe do segredo, mas não é quem finge.
    expect(subtitle(HALL)).toHaveTextContent('Em segredo');
    expect(guest(snapshot, story[feigning].playerIds[0])).toHaveClass('feigning');
    expect(picture(HALL).querySelectorAll('.aside')).toHaveLength(guests().length - 1);

    for (let i = feigning; i < worried; i++) await user.click(next());
    expect(guest(snapshot, story[worried].playerIds[0])).toHaveClass('watching');
    expect(scene(HALL).querySelector('.secrecy')).not.toBeInTheDocument();
    // Quem ainda não desceu não está no salão.
    expect(within(picture(HALL)).queryByTitle(nameOf(snapshot, story[worried].playerIds[1]))).not.toBeInTheDocument();
  });

  it('a porta espera por mais alguém, fecha, e a cadeira que sobrou ganha um nome', async () => {
    const snapshot = breakfast('player', { drama: true });
    const story = storyOf(snapshot);
    const news = stepOf(snapshot, closes);
    const victim = nameOf(snapshot, story[news - 1].playerIds[0]);
    const { user } = await open(snapshot);
    for (let i = 1; i < news - 1; i++) await user.click(next());
    expect(subtitle(HALL)).toHaveTextContent('Mais alguém vem?');
    expect(door('waiting')).toBeInTheDocument();
    expect(picture(HALL)).not.toHaveClass('cold');
    expect(guests()).toHaveLength(snapshot.state.activePlayers.length);
    expect(picture(HALL).querySelector('.ghost')).not.toBeInTheDocument();

    await user.click(next());
    expect(door('closing')).toBeInTheDocument();
    expect(picture(HALL)).toHaveClass('cold');
    expect(within(picture(HALL)).getByTitle(`${victim} · Assassinado(a)`).closest('.ghost')).toBeInTheDocument();
    // Uma cadeira para cada um, contando a que fica vazia.
    expect(picture(HALL).querySelectorAll('.onlyWide.chair').length).toBeLessThanOrEqual(snapshot.state.activePlayers.length + 1);
    expect(over()).toBeInTheDocument();
  });

  it('quem apresenta entra para comentar a notícia, e a cena acaba com a fala', async () => {
    const snapshot = breakfast('player', { drama: true, host: ALAN });
    const news = stepOf(snapshot, closes);
    retell(snapshot, (story) => [...story.slice(0, news), ...eventsFrom(snapshot, [remark(snapshot, 'MURDER', story[news - 1].playerIds[0])]), ...story.slice(news)]);
    const { user } = await open(snapshot);
    for (let i = 1; i < news; i++) await user.click(next());
    expect(over()).not.toBeInTheDocument();
    expect(picture(HALL).querySelector('.presenter')).not.toBeInTheDocument();
    await user.click(next());
    expect(over()).toBeInTheDocument();
    expect(door('presenting')).toBeInTheDocument();
    expect(within(picture(HALL)).getByTitle('Alan Cumming')).toBeInTheDocument();
    expect(within(scene(HALL)).getByText('Alan Cumming', { selector: '.speaker' })).toBeInTheDocument();
  });

  it('se todos desceram, sobra a luz da manhã', async () => {
    const snapshot = recorded('player', (r) => r.state.phase === 'BREAKFAST' && storyOf(r).some((e) => e.text.startsWith('Todos desceram')), null);
    snapshot.state.season.drama = true;
    const { user } = await open(snapshot);
    await user.click(all());
    expect(picture(HALL)).toHaveClass('warm');
    expect(picture(HALL).querySelector('.ghost')).not.toBeInTheDocument();
    expect(subtitle(HALL)).toHaveTextContent('Todos desceram.');
  });

  it('na manhã dos caixões ninguém entra no salão: a história segue sem cena', async () => {
    const snapshot = breakfast('player', { drama: true });
    retell(snapshot, () =>
      eventsFrom(snapshot, [
        { kind: 'NARRATION', text: 'Não há café esta manhã. Todos são chamados ao pátio, onde três caixões esperam.', playerIds: [] },
        { kind: 'NARRATION', text: 'Um caixão se abre vazio.', playerIds: [] },
      ]),
    );
    await open(snapshot);
    expect(counter()).toBe('1 de 2');
    expect(screen.queryByRole('region', { name: HALL })).not.toBeInTheDocument();
    expect(document.querySelector('.picture')).not.toBeInTheDocument();
  });
});

describe('a entrada no café, sem o modo drama', () => {
  const still = () => document.querySelector<HTMLElement>('.picture');

  it('a imagem passa sozinha em cima da narrativa inteira, sem legenda nem botões', async () => {
    for (const mode of ['automatic', 'player'] as const) {
      const snapshot = breakfast(mode);
      const view = await open(snapshot);
      expect(bar()).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: HALL })).not.toBeInTheDocument();
      expect(still()).toHaveClass('cold');
      expect(still()).toHaveAttribute('aria-hidden', 'true');
      expect(still()!.querySelectorAll('.guest.walking')).toHaveLength(snapshot.state.activePlayers.length);
      // Em fila: cada um sai da porta um pouco depois do anterior.
      const waits = [...still()!.querySelectorAll<HTMLElement>('.guest.walking')].map((g) => Number.parseFloat(g.style.getPropertyValue('--wait')));
      expect(waits).toEqual(waits.toSorted((a, b) => a - b));
      expect(new Set(waits).size).toBe(waits.length);
      expect(screen.getAllByText(/A porta não abre mais/)).toHaveLength(1);
      view.unmount();
    }
  });

  it('antes de descer e nos outros momentos do dia, não há imagem', async () => {
    const before = await open(recorded('automatic', (r) => r.state.phase === 'BREAKFAST' && !r.state.phaseSimulated, null));
    expect(still()).not.toBeInTheDocument();
    before.unmount();
    await open(recorded('automatic', (r) => r.state.phase === 'MISSION' && r.state.phaseSimulated, null));
    expect(still()).not.toBeInTheDocument();
  });

  it('ninguém começa a andar antes de a imagem estar à vista', async () => {
    await outOfSight(async (appear) => {
      await open(breakfast('automatic'));
      expect(still()!.parentElement).toHaveClass('waiting');
      act(appear);
      expect(still()!.parentElement).not.toHaveClass('waiting');
    });
  });
});
