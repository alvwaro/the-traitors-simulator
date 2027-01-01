import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PhraseTone, SimulationEventKind } from '../../../domain/enums';
import type { Player, PlayerView, SimulationEventRecord } from '../../../domain/models';
import type { FakeApi } from '../../../test/fakeApi';
import { eventsFrom, recorded, retell, storyOf, type Recorded } from '../../../test/hosted';
import { all, bar, counter, next, open } from '../../../test/stage';

type Line = [kind: SimulationEventKind, tone: PhraseTone | null, text: string, players: Player[]];

interface Table {
  snapshot: Recorded;
  me: Player;
  /** Os dois nomes e alguém de fora. */
  left: Player;
  right: Player;
  other: Player;
}

/** A mesa que um embate abriu: os dois nomes já foram ditos, e os votos esperam a sua palavra (ou o seu voto). */
function table({ mine = false, need = 'RIVALRY', ...rivalry }: Partial<NonNullable<PlayerView['rivalry']>> & { mine?: boolean; need?: 'RIVALRY' | 'VOTE' } = {}): Table {
  const snapshot = recorded('player', (s) => s.state.phase === 'ROUND_TABLE' && s.state.player?.need === 'VOTE', null);
  const view = snapshot.state.player!;
  const me = snapshot.state.activePlayers.find((p) => p.id === view.playerId)!;
  const [a, right, other] = snapshot.state.activePlayers.filter((p) => p !== me);
  const left = mine ? me : a;
  Object.assign(view, { need, canTalk: false, rivalry: { ids: [left.id, right.id], playsLeft: 2, used: [], declaredId: null, ...rivalry } });
  tell(snapshot, [
    ['NARRATION', null, 'As velas estão acesas. 13 jogadores se sentam à mesa redonda.', []],
    ['CLASH', 'CONFLICT', '{user} se levanta: "{user1}, hoje é você ou eu."', [left, right]],
    ['CLASH', 'CONFLICT', '{user} devolve na hora: "Engraçado, {user1}. Eu ia dizer o mesmo."', [right, left]],
    ['RIVALRY', null, 'Dois nomes, e só dois: {user} e {user1}. De que lado cada um está, ninguém conta.', [left, right]],
  ]);
  return { snapshot, me, left, right, other };
}

/** Acrescenta linhas à história da mesa. */
function tell(snapshot: Recorded, lines: Line[]) {
  const before = storyOf(snapshot).length;
  const events = eventsFrom(
    snapshot,
    lines.map(([kind, , text, players]) => ({ kind, text, playerIds: players.map((p) => p.id) })),
  ).map((e, i): SimulationEventRecord => ({ ...e, id: `mesa-${before + i}`, sequence: before + i + 1, tone: lines[i][1] }));
  retell(snapshot, (story) => [...story, ...events]);
}

const panel = () => screen.getByRole('heading', { name: 'Rivalidade Mortal: a sua palavra' }).closest('section')!;
const button = (name: string | RegExp) => within(panel()).getByRole('button', { name });
const votePanel = () => screen.getByRole('heading', { name: 'Seu voto' }).closest('section')!;
const posted = (api: FakeApi, path: RegExp) => api.calls.filter((c) => c.method === 'POST' && path.test(c.path)).map((c) => c.body);
const plays = (api: FakeApi) => posted(api, /\/rivalry$/);

beforeEach(() => sessionStorage.clear());

describe('Rivalidade Mortal: a sua palavra', () => {
  it('mostra os dois nomes e o que dá para dizer de cada um, depois do embate e antes de qualquer voto', async () => {
    const { snapshot, left, right } = table();
    await open(snapshot);
    const call = screen.getByText(/De que lado cada um está, ninguém conta/);
    expect(call.compareDocumentPosition(panel()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(panel()).getByText(/você tem 2 falas/)).toBeInTheDocument();
    for (const { name } of [left, right]) {
      for (const label of [`Voto em ${name}`, `Contra ${name}`, `Defender ${name}`, `Tirar ${name}`]) expect(button(label)).toBeEnabled();
    }
    expect(screen.queryByRole('heading', { name: 'Seu voto' })).not.toBeInTheDocument();
  });

  it('cada fala vai com o nome escolhido; pedir calma e o silêncio são para a mesa inteira', async () => {
    const { snapshot, left, right } = table();
    const { api, user } = await open(snapshot);
    await user.click(button(`Voto em ${left.name}`));
    await waitFor(() => expect(plays(api).at(-1)).toEqual({ move: 'DECLARE', targetId: left.id }));
    await user.click(button(`Contra ${right.name}`));
    await waitFor(() => expect(plays(api).at(-1)).toEqual({ move: 'PRESSURE', targetId: right.id }));
    await user.click(button(`Defender ${left.name}`));
    await waitFor(() => expect(plays(api).at(-1)).toEqual({ move: 'DEFEND', targetId: left.id }));
    await user.click(button(/^Pedir calma/));
    await waitFor(() => expect(plays(api).at(-1)).toEqual({ move: 'CALM' }));
    await user.click(button(/^Ficar em silêncio/));
    await waitFor(() => expect(plays(api).at(-1)).toEqual({ move: 'SILENCE' }));
    expect(plays(api)).toHaveLength(5);
  });

  it('trocar um dos nomes pergunta quem entra no lugar: qualquer um à mesa, menos os dois e você', async () => {
    const { snapshot, me, left, right, other } = table();
    const { api, user } = await open(snapshot);
    await user.click(button(`Tirar ${right.name}`));
    const dialog = screen.getByRole('dialog', { name: `Quem entra no lugar de ${right.name}?` });
    const options = within(dialog).getAllByTitle(/.+/).map((b) => b.title);
    expect(options).toHaveLength(snapshot.state.activePlayers.length - 3);
    for (const { name } of [me, left, right]) expect(options).not.toContain(name);

    // Dá para desistir sem gastar a fala.
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(plays(api)).toHaveLength(0);

    await user.click(button(`Tirar ${left.name}`));
    await user.click(within(screen.getByRole('dialog')).getByTitle(other.name));
    await waitFor(() => expect(plays(api)).toEqual([{ move: 'SWAP', targetId: left.id, swapId: other.id }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('com o seu nome no embate, você se defende, aponta para o outro lado ou tenta sair da mira', async () => {
    const { snapshot, me, right } = table({ mine: true });
    const { api, user } = await open(snapshot);
    for (const label of ['Me defender', 'Tirar o meu nome', `Voto em ${right.name}`, `Contra ${right.name}`, `Tirar ${right.name}`]) expect(button(label)).toBeEnabled();
    // Ninguém vota em si, nem pede que poupem o rival.
    for (const label of [`Voto em ${me.name}`, `Contra ${me.name}`, `Defender ${right.name}`]) expect(within(panel()).queryByRole('button', { name: label })).not.toBeInTheDocument();
    await user.click(button('Me defender'));
    await waitFor(() => expect(plays(api).at(-1)).toEqual({ move: 'DEFEND', targetId: me.id }));
    await user.click(button('Tirar o meu nome'));
    expect(screen.getByRole('dialog', { name: 'Quem entra no seu lugar?' })).toBeInTheDocument();
  });

  it('cada fala vale uma vez por mesa', async () => {
    const first = table({ used: ['PRESSURE'], playsLeft: 1 });
    const view = await open(first.snapshot);
    expect(within(panel()).getByText(/você ainda tem uma fala/)).toBeInTheDocument();
    expect(button(`Contra ${first.left.name}`)).toBeDisabled();
    expect(within(panel()).getAllByText('Você já disse isso nesta mesa.')).toHaveLength(1);
    expect(button(`Defender ${first.left.name}`)).toBeEnabled();
    // Quem já falou não fica em silêncio: segue para o voto.
    expect(button(/^Ir para o voto/)).toBeEnabled();
    view.unmount();

    await open(table({ used: ['CALM'], playsLeft: 1 }).snapshot);
    expect(button(/^Pedir calma/)).toBeDisabled();
    expect(within(panel()).getByText('Você já tentou nesta mesa.')).toBeInTheDocument();
  });

  it('se a fala não chegar ao castelo, nada se perde: dá para tentar de novo', async () => {
    const { snapshot, left } = table();
    const { api, user } = await open(snapshot);
    api.fail = true;
    await user.click(button(`Contra ${left.name}`));
    expect(await screen.findByText('Falhou de propósito')).toBeInTheDocument();
    expect(button(`Contra ${left.name}`)).toBeEnabled();
  });
});

describe('o voto com o embate de pé', () => {
  it('os dois nomes vêm na frente, e o voto vai em um deles', async () => {
    const { snapshot, left, right, other } = table({ need: 'VOTE', used: ['PRESSURE', 'DEFEND'], playsLeft: 0 });
    const { api, user } = await open(snapshot);
    expect(screen.queryByRole('heading', { name: 'Rivalidade Mortal: a sua palavra' })).not.toBeInTheDocument();
    const vote = within(votePanel());
    expect(vote.getByText(/A mesa vai escrever um destes dois nomes/)).toBeInTheDocument();
    expect(vote.queryByTitle(other.name)).not.toBeInTheDocument();
    expect(vote.getByRole('button', { name: 'Escolha um nome' })).toBeDisabled();
    await user.click(vote.getByTitle(left.name));
    await user.click(vote.getByTitle(right.name));
    await user.click(vote.getByRole('button', { name: `Votar em ${right.name}` }));
    await waitFor(() => expect(posted(api, /\/simulate$/).at(-1)).toMatchObject({ decision: { voteTargetId: right.id } }));
  });

  it('quem declarou o voto chega com o nome marcado, e pode mudar de ideia (até para fora do embate)', async () => {
    const { snapshot, me, left, right, other } = table({ need: 'VOTE' });
    snapshot.state.player!.rivalry = { ids: [left.id, right.id], playsLeft: 0, used: ['DECLARE', 'CALM'], declaredId: left.id };
    const { api, user } = await open(snapshot);
    const vote = within(votePanel());
    expect(vote.getByText(`Você declarou o voto em ${left.name}, e a mesa vai conferir.`, { exact: false })).toBeInTheDocument();
    expect(vote.getByTitle(left.name)).toHaveAttribute('aria-pressed', 'true');

    await user.click(vote.getByRole('button', { name: 'Votar em outra pessoa' }));
    expect(vote.getByText(/Fora do embate, o seu voto vai sozinho/)).toBeInTheDocument();
    expect(vote.queryByTitle(me.name)).not.toBeInTheDocument();
    expect(vote.getAllByTitle(left.name)).toHaveLength(1);
    await user.click(vote.getByTitle(other.name));
    expect(vote.getByTitle(left.name)).toHaveAttribute('aria-pressed', 'false');
    await user.click(vote.getByRole('button', { name: `Votar em ${other.name}` }));
    await waitFor(() => expect(posted(api, /\/simulate$/).at(-1)).toMatchObject({ decision: { voteTargetId: other.id } }));
  });

  it('o seu próprio nome aparece no embate, mas não é uma escolha', async () => {
    const { snapshot, me, right } = table({ mine: true, need: 'VOTE' });
    await open(snapshot);
    const vote = within(votePanel());
    expect(vote.getByTitle(me.name).tagName).toBe('DIV');
    expect(vote.getByText('Você', { selector: '.caption' })).toBeInTheDocument();
    expect(vote.getByTitle(right.name).tagName).toBe('BUTTON');
  });
});

describe('o embate na narrativa da mesa', () => {
  it('os dois nomes aparecem frente a frente, e o bate-boca vem um de cada lado', async () => {
    const { snapshot, left, right } = table();
    tell(snapshot, [
      ['CLASH', 'ACCUSATION', '{user} chama a mesa: "Juntem as peças."', [left]],
      ['CLASH', 'CONFLICT', '{user} não acredita: "Logo você?"', [right]],
      ['CLASH', null, 'Algumas cabeças se mexem, mas as penas continuam onde estavam.', []],
      ['CLASH', 'FRIENDLY', '{user} cochicha: "Eu ouvi você."', [right]],
    ]);
    const whisper = storyOf(snapshot).at(-1)!;
    whisper.isPrivate = true;
    await open(snapshot);

    const card = screen.getByRole('heading', { name: 'Rivalidade Mortal', level: 4 }).closest('article')!;
    expect(within(card).getByTitle(left.name)).toBeInTheDocument();
    expect(within(card).getByTitle(right.name)).toBeInTheDocument();
    const said = (text: RegExp) => screen.getByText(text).closest('article')!;
    expect(said(/hoje é você ou eu/)).toHaveClass('fromLeft');
    expect(said(/Eu ia dizer o mesmo/)).toHaveClass('fromRight');
    expect(said(/Juntem as peças/)).toHaveClass('fromLeft');
    expect(said(/Logo você/)).toHaveClass('fromRight');
    // A reação da mesa não é de ninguém, e a conversa recomeça depois dela.
    expect(screen.getByText(/as penas continuam onde estavam/)).toHaveClass('table');
    expect(said(/Eu ouvi você/)).toHaveClass('fromLeft');
    expect(within(said(/Eu ouvi você/)).getByText('Só você ouve.')).toBeInTheDocument();
    expect(screen.getAllByText('Só você ouve.')).toHaveLength(1);
  });

  it('no drama, a sua fala aparece na hora e as respostas vêm uma a uma; o painel espera', async () => {
    const { snapshot, me, left, right } = table();
    snapshot.state.season.drama = true;
    const { api, user } = await open(snapshot);
    expect(counter()).toBe('1 de 4');
    expect(screen.queryByRole('heading', { name: 'Rivalidade Mortal: a sua palavra' })).not.toBeInTheDocument();
    await user.click(all());

    const after = structuredClone(snapshot);
    tell(after, [
      ['CLASH', 'ACCUSATION', '{user} chama a mesa: "Todas as peças levam a {user1}."', [me, right]],
      ['CLASH', 'CONFLICT', '{user} não acredita: "Logo você, {user1}?"', [right, me]],
      ['CLASH', null, 'A mesa se vira para {user}.', [right]],
    ]);
    after.state.player!.rivalry = { ids: [left.id, right.id], playsLeft: 1, used: ['PRESSURE'], declaredId: null };
    const say = button(`Contra ${right.name}`);
    api.snapshot = after;
    await user.click(say);
    expect(await screen.findByText(/Todas as peças levam a/)).toBeInTheDocument();
    expect(counter()).toBe('5 de 7');
    expect(screen.queryByText(/Logo você/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Rivalidade Mortal: a sua palavra' })).not.toBeInTheDocument();
    await user.click(next());
    await user.click(next());
    expect(bar()).not.toBeInTheDocument();
    expect(within(panel()).getByText(/você ainda tem uma fala/)).toBeInTheDocument();
  });
});
