import { blindfoldCue } from '@traitors/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayHistory } from '../../../domain/models';
import { FakeApi, type Snapshot } from '../../../test/fakeApi';
import { ALAN, arrival, CLAUDIA, eventsFrom, nameOf, recorded, remark, retell, selection, todayOf, towerLines, type Recorded } from '../../../test/hosted';
import { renderApp, settled } from '../../../test/render';

async function open(snapshot: Snapshot, path = '') {
  const api = new FakeApi();
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}${path}`, api);
  await settled();
  return { ...view, api };
}

const bar = () => screen.queryByRole('group', { name: 'Avançar na história' });
const counter = () => bar()?.textContent?.match(/\d+ de \d+/)?.[0];
const next = () => within(bar()!).getByRole('button', { name: 'Próximo' });
const all = () => within(bar()!).getByRole('button', { name: 'Mostrar tudo' });
const scene = (name: string) => screen.getByRole('region', { name });
/** O quadro em cima da legenda (é desenho: não existe para o leitor de tela). */
const picture = (name: string) => scene(name).querySelector<HTMLElement>('.picture')!;
const subtitle = (name: string) => scene(name).querySelector<HTMLElement>('.subtitle')!;
const storyOf = (s: Recorded) => todayOf(s).events.filter((e) => e.phase === s.state.phase && e.kind !== 'PLAYER' && e.kind !== 'REACTION');
/** Quantas linhas até esta (contando ela). */
const stepOf = (s: Recorded, test: (text: string) => boolean) => storyOf(s).findIndex((e) => test(e.text)) + 1;

const ARRIVAL = 'A chegada ao castelo';
const TABLE = 'A escolha dos Traidores';

beforeEach(() => sessionStorage.clear());

describe('a chegada, com apresentador(a)', () => {
  it('na automática (e sem o modo drama), a cena é contada fala por fala, e o resto espera por ela', async () => {
    const snapshot = arrival('automatic');
    const story = storyOf(snapshot);
    const total = story.findLastIndex((e) => e.kind === 'HOST') + 1;
    const rest = () => screen.queryByText(/já conquistou o salão/);
    const { user } = await open(snapshot);

    // Primeiro, só os portões se abrindo: quem apresenta ainda não apareceu.
    expect(counter()).toBe(`1 de ${total}`);
    expect(subtitle(ARRIVAL)).toHaveTextContent('Os portões do castelo se abrem');
    expect(picture(ARRIVAL)).not.toHaveClass('open');
    expect(rest()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avançar' })).toBeDisabled();

    // Quem apresenta surge na porta, com a foto e o nome.
    await user.click(next());
    expect(picture(ARRIVAL)).toHaveClass('open');
    expect(within(picture(ARRIVAL)).getByTitle('Alan Cumming')).toBeInTheDocument();
    await user.click(next());
    expect(within(scene(ARRIVAL)).getByText('Alan Cumming', { selector: '.speaker' })).toBeInTheDocument();

    // "Por enquanto, vocês são todos iguais"... e a fala da mesa redonda, que deixa o castelo vermelho.
    const divided = stepOf(snapshot, (t) => t.includes('mesa redonda') && t.includes('Traidores'));
    for (let i = 3; i < divided; i++) {
      expect(picture(ARRIVAL)).not.toHaveClass('omen');
      await user.click(next());
    }
    expect(story[divided - 2].text).toMatch(/vocês são todos iguais/i);
    expect(picture(ARRIVAL)).toHaveClass('omen');

    await user.click(all());
    expect(bar()).not.toBeInTheDocument();
    expect(picture(ARRIVAL)).toHaveClass('entering');
    expect(rest()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avançar' })).toBeEnabled();
  });

  it('quem apresenta chama alguém de lado, e a pergunta ao grupo separa quem se adianta de quem se esconde', async () => {
    const snapshot = arrival('automatic', CLAUDIA);
    const story = storyOf(snapshot);
    const called = story.findIndex((e) => e.kind === 'HOST' && e.playerIds.length === 1);
    const asked = story.findIndex((e) => e.kind === 'HOST' && e.playerIds.length === 2);
    const { user } = await open(snapshot);
    const guest = (id: string) => within(picture(ARRIVAL)).getByTitle(nameOf(snapshot, id)).closest('.guest');
    for (let i = 0; i < called; i++) await user.click(next());
    expect(guest(story[called].playerIds[0])).toHaveClass('called');
    expect(picture(ARRIVAL).querySelectorAll('.dimmed')).toHaveLength(snapshot.state.activePlayers.length - 1);
    expect(picture(ARRIVAL)).toHaveClass('close');

    for (let i = called; i < asked; i++) await user.click(next());
    expect(guest(story[asked].playerIds[0])).toHaveClass('bold');
    expect(guest(story[asked].playerIds[1])).toHaveClass('shy');
    // Sem foto, quem apresenta é uma silhueta de capa e castiçal.
    expect(picture(ARRIVAL).querySelector('.presenter svg')).toBeInTheDocument();
    expect(within(picture(ARRIVAL)).queryByTitle('Claudia Winkleman')).not.toBeInTheDocument();
  });

  it('dá para rever todas as falas depois que a cena termina', async () => {
    const snapshot = arrival('automatic');
    const { user } = await open(snapshot);
    expect(screen.queryByRole('button', { name: 'Rever as falas' })).not.toBeInTheDocument();
    await user.click(all());
    const review = screen.getByRole('button', { name: 'Rever as falas' });
    expect(review).toHaveAttribute('aria-expanded', 'false');
    await user.click(review);
    // Uma foto e um nome só, com as falas seguidas.
    const article = within(scene(ARRIVAL)).getByRole('article');
    expect(within(article).getAllByText('Alan Cumming')).toHaveLength(1);
    expect(article.querySelectorAll('.quote').length).toBeGreaterThan(5);
    await user.click(screen.getByRole('button', { name: 'Ocultar as falas' }));
    expect(within(scene(ARRIVAL)).queryByRole('article')).not.toBeInTheDocument();
  });

  it('no modo Jogador, as conversas e as primeiras impressões vêm depois da cena', async () => {
    const snapshot = arrival('player');
    const { user } = await open(snapshot);
    expect(screen.getByText('Papel ainda não sorteado')).toBeInTheDocument();
    expect(screen.queryByText(/já conquistou o salão/)).not.toBeInTheDocument();
    // O drama está desligado: só a cena é contada aos poucos, e o resto do momento vem de uma vez.
    const total = Number(counter()!.split(' de ')[1]);
    for (let i = 1; i < total; i++) await user.click(next());
    expect(bar()).not.toBeInTheDocument();
    expect(screen.getByText(/já conquistou o salão/)).toBeInTheDocument();
  });

  it('com o modo drama, a barra continua depois da cena até o fim do momento', async () => {
    const snapshot = arrival('player');
    snapshot.state.season.drama = true;
    const story = storyOf(snapshot);
    const { user } = await open(snapshot);
    expect(counter()).toBe(`1 de ${story.length}`);
    const last = story.findLastIndex((e) => e.kind === 'HOST') + 1;
    expect(last).toBeLessThan(story.length);
    for (let i = 1; i < last; i++) await user.click(next());
    // A cena acabou, mas o momento não.
    expect(picture(ARRIVAL)).toHaveClass('entering');
    expect(counter()).toBe(`${last} de ${story.length}`);
    await user.click(next());
    expect(screen.getByText(/já conquistou o salão/)).toBeInTheDocument();
  });

  it('a tela vai até a cena quando ela começa, e não se mexe de uma fala para outra', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      const { user } = await open(arrival('automatic'));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView.mock.contexts[0]).toBe(scene(ARRIVAL));
      await user.click(next());
      await user.click(next());
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });
});

describe('a escolha dos Traidores, com apresentador(a)', () => {
  it('quem assiste vê as vendas e cada toque no ombro; os Traidores só são listados no fim', async () => {
    const snapshot = selection('automatic');
    const on = stepOf(snapshot, (t) => blindfoldCue(t) === 'ON');
    const off = stepOf(snapshot, (t) => blindfoldCue(t) === 'OFF');
    const touch = stepOf(snapshot, (t) => t.startsWith('Um toque no ombro'));
    const traitor = nameOf(snapshot, storyOf(snapshot)[touch - 1].playerIds[0]);
    const seat = () => within(picture(TABLE)).getByTitle(traitor).closest('.seat');
    const { user } = await open(snapshot);
    const go = async (from: number, to: number) => {
      for (let i = from; i < to; i++) await user.click(next());
    };

    expect(picture(TABLE)).toHaveAttribute('data-view', 'mesa');
    expect(picture(TABLE)).not.toHaveClass('dark');
    await go(1, on);
    expect(picture(TABLE)).toHaveClass('dark');
    expect(picture(TABLE).querySelector('.cloth')).not.toBeInTheDocument();
    expect(seat()).not.toHaveAttribute('data-tapped');

    await go(on, touch);
    expect(subtitle(TABLE)).toHaveTextContent('Só o público vê');
    expect(seat()).toHaveAttribute('data-tapped');
    expect(picture(TABLE)).toHaveClass('touch');
    expect(screen.queryByRole('heading', { name: 'Os traidores' })).not.toBeInTheDocument();

    await go(touch, off);
    expect(picture(TABLE)).not.toHaveClass('dark');
    expect(picture(TABLE)).not.toHaveClass('over');
    await user.click(all());
    expect(picture(TABLE)).toHaveClass('over');
    expect(screen.getByRole('heading', { name: 'Os traidores' })).toBeInTheDocument();
  });

  it('quem joga fica de venda: os passos param atrás da cadeira, e o papel só aparece no fim', async () => {
    const snapshot = selection('player', CLAUDIA, 'TRAITOR');
    const on = stepOf(snapshot, (t) => blindfoldCue(t) === 'ON');
    const mine = storyOf(snapshot).findIndex((e) => e.isPrivate) + 1;
    const touch = stepOf(snapshot, (t) => t.startsWith('Um toque no ombro'));
    const { user } = await open(snapshot);
    for (let i = 1; i < on; i++) await user.click(next());
    expect(picture(TABLE)).toHaveAttribute('data-view', 'vendado');
    expect(picture(TABLE).querySelector('.cloth')).toBeInTheDocument();
    for (let i = on; i < mine; i++) await user.click(next());
    expect(subtitle(TABLE)).toHaveTextContent('Só você percebe');
    expect(picture(TABLE)).toHaveClass('heartbeat');
    for (let i = mine; i < touch; i++) await user.click(next());
    expect(picture(TABLE)).toHaveClass('touch');
    // Ninguém mais aparece marcado: de venda, você só sabe do seu ombro.
    expect(picture(TABLE).querySelector('[data-tapped]')).not.toBeInTheDocument();
    expect(screen.getByText('Papel ainda não sorteado')).toBeInTheDocument();
    expect(screen.queryByText(/Um toque no ombro\. Você é Traidor/)).not.toBeInTheDocument();

    await user.click(all());
    expect(picture(TABLE)).toHaveAttribute('data-view', 'mesa');
    expect(screen.getByText(/Um toque no ombro\. Você é Traidor/)).toBeInTheDocument();
    expect(screen.queryByText('Papel ainda não sorteado')).not.toBeInTheDocument();
  });

  it('Fiel: os passos seguem adiante, e o cartão passa a dizer "Fiel"', async () => {
    const snapshot = selection('player', ALAN, 'FAITHFUL');
    const { user } = await open(snapshot);
    await user.click(all());
    expect(screen.getByText('Ninguém tocou no seu ombro.')).toBeInTheDocument();
    expect(screen.getByText('Fiel', { selector: 'p' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rever as falas' }));
    // Na revisão, as linhas que só você percebe continuam marcadas (uma vez para as seguidas).
    expect(within(scene(TABLE)).getAllByText('Só você percebe')).toHaveLength(1);
  });

  it('sem apresentador(a), não há cena nem passo a passo: tudo de uma vez, como sempre foi', async () => {
    await open(recorded('automatic', (s) => s.state.phase === 'TRAITOR_SELECTION' && s.state.phaseSimulated, null));
    expect(screen.queryByRole('region', { name: TABLE })).not.toBeInTheDocument();
    expect(bar()).not.toBeInTheDocument();
    expect(screen.getByText(/À meia-noite, todos se sentam em círculo/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Os traidores' })).toBeInTheDocument();
  });
});

describe('temporada manual com apresentador(a)', () => {
  it('a chegada tem a cena inteira, montada na tela', async () => {
    const snapshot = recorded('manual', (s) => s.state.phase === 'ARRIVAL');
    const { user } = await open(snapshot);
    expect(subtitle(ARRIVAL)).toHaveTextContent(`${snapshot.state.activePlayers.length} desconhecidos chegam às Highlands`);
    await user.click(all());
    expect(bar()).not.toBeInTheDocument();
    expect(subtitle(ARRIVAL)).toHaveTextContent('Alan Cumming');
  });

  it('a cena para de vendas postas para você escolher; confirmados os Traidores, ela segue sozinha até o fim', async () => {
    const before = recorded('manual', (s) => s.label === '1:TRAITOR_SELECTION:antes');
    const after = recorded('manual', (s) => s.label === '1:TRAITOR_SELECTION:depois');
    const traitors = after.state.activePlayers.filter((p) => p.role === 'TRAITOR');
    const { user, api } = await open(before);
    expect(screen.queryByRole('button', { name: 'Confirmar traidores' })).not.toBeInTheDocument();
    await user.click(all());
    // Pausa: ainda no escuro, e o formulário aparece.
    expect(picture(TABLE)).toHaveClass('dark');
    expect(picture(TABLE)).not.toHaveClass('over');
    for (const { name } of traitors) await user.click(screen.getByRole('button', { name: (label) => label.includes(name) }));

    api.snapshot = after;
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      await user.click(screen.getByRole('button', { name: 'Confirmar traidores' }));
      // O primeiro toque aparece sem mais nenhum clique, com a cena de volta à vista.
      await waitFor(() => expect(subtitle(TABLE)).toHaveTextContent(`Um toque no ombro: ${traitors[0].name} agora é Traidor(a).`));
      expect(scrollIntoView.mock.contexts).toContain(scene(TABLE));
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
    expect(screen.queryByRole('button', { name: 'Confirmar traidores' })).not.toBeInTheDocument();
    await user.click(all());
    expect(picture(TABLE)).toHaveClass('over');
    expect(picture(TABLE).querySelectorAll('[data-tapped]')).toHaveLength(traitors.length);
  });

  it('depois da abertura, só uma fala em cima do formulário da fase', async () => {
    await open(recorded('manual', (s) => s.label === '1:MISSION:antes'));
    expect(bar()).not.toBeInTheDocument();
    const speech = screen.getByText('Alan Cumming', { selector: '.speaker' }).closest('article')!;
    expect(speech.querySelectorAll('.quote')).toHaveLength(1);
    expect(speech.compareDocumentPosition(screen.getByRole('button', { name: 'Registrar missão' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sem apresentador(a), a fase é só o formulário', async () => {
    await open(recorded('manual', (s) => s.label === '1:TRAITOR_SELECTION:antes', null));
    expect(screen.getByRole('button', { name: 'Confirmar traidores' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: TABLE })).not.toBeInTheDocument();
  });
});

describe('quem apresenta no meio da narrativa', () => {
  const breakfast = (host = ALAN) => {
    const s = recorded('automatic', (r) => r.state.phase === 'BREAKFAST' && r.state.phaseSimulated && todayOf(r).events.some((e) => e.kind === 'MURDER'), host);
    return retell(s, (story) => {
      const at = story.findIndex((e) => e.kind === 'MURDER') + 1;
      return [...story.slice(0, at), ...eventsFrom(s, [remark(s, 'MURDER', story[at - 1].playerIds[0])]), ...story.slice(at)];
    });
  };

  it('no café, um comentário logo depois da revelação, assinado', async () => {
    const snapshot = breakfast();
    await open(snapshot);
    const speech = screen.getByText('Alan Cumming', { selector: '.speaker' }).closest('article')!;
    expect(within(speech).getByTitle('Alan Cumming')).toBeInTheDocument();
    expect(screen.getByText(/A porta não abre mais/).compareDocumentPosition(speech) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Não abre outra parte da história.
    expect(screen.getAllByText('Revelação')).toHaveLength(1);
  });

  it('se quem apresentava saiu da temporada, as falas já ditas ficam, sem nome nem foto', async () => {
    const snapshot = breakfast();
    snapshot.state.season.host = null;
    await open(snapshot);
    const speech = screen.getByText('Quem apresenta', { selector: '.speaker' }).closest('article')!;
    expect(speech.querySelector('.quote')).toBeInTheDocument();
    expect(within(speech).queryByRole('img')).not.toBeInTheDocument();
  });

  it('na primeira noite, a fala da torre abre o momento e só os Traidores ouvem', async () => {
    const snapshot = recorded('player', (s) => s.state.phase === 'TRAITORS_MEETING' && s.state.player?.need === 'TOWER' && s.state.day === 1);
    const me = snapshot.state.player!;
    retell(snapshot, () => eventsFrom(snapshot, towerLines(snapshot, [me.playerId, ...me.fellowTraitorIds])));
    snapshot.state.season.drama = true;
    const { user } = await open(snapshot);
    // A fala de abertura já está à vista, antes de qualquer conversa.
    const speech = screen.getByText('Alan Cumming', { selector: '.speaker' }).closest('article')!;
    expect(within(speech).getByText('Só os Traidores ouvem')).toBeInTheDocument();
    expect(bar()).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Exibir informações' }));
    expect(speech).toBeInTheDocument();
  });

  it('no drama, a fala que abre o momento vem junto do primeiro acontecimento', async () => {
    const snapshot = recorded('player', (s) => s.state.phase === 'ROUND_TABLE' && s.state.phaseSimulated && s.state.player?.need === 'REVOTE');
    snapshot.state.season.drama = true;
    retell(snapshot, (story) => [...eventsFrom(snapshot, [remark(snapshot, 'TABLE')]), ...story]);
    const total = storyOf(snapshot).length;
    await open(snapshot);
    expect(counter()).toBe(`2 de ${total}`);
    expect(screen.getByText('Alan Cumming', { selector: '.speaker' })).toBeInTheDocument();
  });

  it('a crônica guarda a cena inteira, com o nome de quem apresenta', async () => {
    const snapshot = arrival('automatic');
    snapshot.history.season.host = ALAN;
    const { user } = await open(snapshot, '/cronica');
    const chapter = screen.getByText(/^Narrativa · Chegada/);
    await user.click(chapter);
    const told = chapter.closest('details') as HTMLElement;
    expect(within(told).getAllByText('Alan Cumming', { selector: '.speaker' })).toHaveLength(1);
    expect(within(told).getByText(/vocês são todos iguais/i)).toBeInTheDocument();
    const days = snapshot.history.days as DayHistory[];
    expect(days[0].events.filter((e) => e.kind === 'HOST').length).toBeGreaterThan(8);
  });
});
