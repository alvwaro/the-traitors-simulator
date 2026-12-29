import { hostStyle } from '@traitors/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Season } from '../../domain/models';
import { ApiError } from '../../services/http/HttpClient';
import { FakeApi, findSnapshot, fixtures, HOSTS, type Snapshot } from '../../test/fakeApi';
import { ALAN, CLAUDIA } from '../../test/hosted';
import { renderApp, settled } from '../../test/render';

/** A última escrita feita na API com esse método e caminho. */
const sent = (api: FakeApi, method: string, path: RegExp) => api.calls.filter((c) => c.method === method && path.test(c.path)).at(-1)?.body;

async function open(path: string, setup: (api: FakeApi) => void = () => {}) {
  const api = new FakeApi();
  setup(api);
  const view = renderApp(path, api);
  await settled();
  return { ...view, api };
}

const button = (name: string | RegExp, root: HTMLElement = document.body) => within(root).getByRole('button', { name });
const radio = (name: string | RegExp, root: HTMLElement = document.body) => within(root).getByRole('radio', { name });
const card = (name: string) => screen.getByRole('article', { name });

describe('a área de apresentadores', () => {
  const PAGE = '/biblioteca/apresentadores';

  it('mostra cada um com o estilo e uma fala, separado dos personagens', async () => {
    const { api } = await open(PAGE);
    expect(screen.getByRole('link', { name: 'Apresentadores' })).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('2 apresentadores')).toBeInTheDocument();
    expect(within(card(ALAN.name)).getByText('Teatral · No espírito de Alan Cumming (EUA)')).toBeInTheDocument();
    expect(within(card(CLAUDIA.name)).getByText('Humor seco · No espírito de Claudia Winkleman (Reino Unido)')).toBeInTheDocument();
    // Falta a foto de um dos dois: o convite para pôr só aparece nele.
    expect(button('Editar', card(ALAN.name))).toBeInTheDocument();
    expect(button('Editar e pôr a foto', card(CLAUDIA.name))).toBeInTheDocument();
    // Os dois do programa já estão aqui: nada a sugerir.
    expect(screen.queryByText('Do programa:')).not.toBeInTheDocument();
    expect(api.calls.some((c) => c.path === '/characters')).toBe(false);
  });

  it('cria uma ficha: nome, estilo (com amostra das falas) e foto opcional', async () => {
    const { api, user } = await open(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Novo(a) apresentador(a)' }));
    expect(button('Adicionar')).toBeDisabled();
    await user.type(screen.getByLabelText('Nome'), '  Nick Mohammed ');

    await user.click(radio(/^Humor seco/));
    const [first, second] = hostStyle('DEADPAN').samples.map((line) => line.slice(1, -1));
    expect(screen.getByText(`“${first}”`)).toBeInTheDocument();
    await user.click(button('Ver outra fala'));
    expect(screen.getByText(`“${second}”`)).toBeInTheDocument();

    await user.click(button('Adicionar'));
    await waitFor(() => expect(sent(api, 'POST', /^\/hosts$/)).toEqual({ name: 'Nick Mohammed', imageUrl: null, persona: 'DEADPAN' }));
    expect(await screen.findByText('3 apresentadores')).toBeInTheDocument();
    expect(card('Nick Mohammed')).toBeInTheDocument();
    expect(screen.getByText('Nick Mohammed entrou para a biblioteca')).toBeInTheDocument();
  });

  it('edita a ficha, e cancelar não grava nada', async () => {
    const { api, user } = await open(PAGE);
    await screen.findByText('2 apresentadores');
    await user.click(button('Editar e pôr a foto', card(CLAUDIA.name)));
    expect(screen.getByLabelText('Nome')).toHaveValue(CLAUDIA.name);
    expect(radio(/^Humor seco/)).toBeChecked();
    await user.click(button('Cancelar'));
    expect(sent(api, 'PATCH', /^\/hosts/)).toBeUndefined();

    await user.click(button('Editar e pôr a foto', card(CLAUDIA.name)));
    await user.type(screen.getByLabelText('Link da foto (opcional)'), 'https://example.com/claudia.png');
    await user.click(button('Salvar alterações'));
    await waitFor(() => expect(sent(api, 'PATCH', /^\/hosts\/host-claudia$/)).toEqual({ name: CLAUDIA.name, imageUrl: 'https://example.com/claudia.png', persona: 'DEADPAN' }));
    await waitFor(() => expect(button('Editar', card(CLAUDIA.name))).toBeInTheDocument());
  });

  it('remove depois de confirmar, explicando o que acontece com as temporadas', async () => {
    const { api, user } = await open(PAGE);
    await screen.findByText('2 apresentadores');
    await user.click(button('Remover', card(ALAN.name)));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('As temporadas que já apresenta continuam com as falas e com a foto.');
    await user.click(button('Remover', dialog));
    await waitFor(() => expect(screen.queryByRole('article', { name: ALAN.name })).not.toBeInTheDocument());
    expect(api.calls.some((c) => c.method === 'DELETE' && c.path === '/hosts/host-alan')).toBe(true);
    expect(screen.getByText('1 apresentador(a)')).toBeInTheDocument();
  });

  it('vazia, oferece os dois do programa', async () => {
    const { api, user } = await open(PAGE, (a) => {
      a.hosts = [];
    });
    expect(await screen.findByText('Ninguém apresenta ainda')).toBeInTheDocument();
    expect(screen.getByText('A escadaria está vazia')).toBeInTheDocument();
    await user.click(button('Adicionar Alan Cumming'));
    await waitFor(() => expect(card('Alan Cumming')).toBeInTheDocument());
    expect(sent(api, 'POST', /^\/hosts$/)).toEqual({ name: 'Alan Cumming', persona: 'THEATRICAL' });
    expect(screen.queryByRole('button', { name: 'Adicionar Alan Cumming' })).not.toBeInTheDocument();
    expect(button('Adicionar Claudia Winkleman')).toBeInTheDocument();
  });

  it('quando a API falha, o que foi digitado não se perde', async () => {
    const { api, user } = await open(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Novo(a) apresentador(a)' }));
    await user.type(screen.getByLabelText('Nome'), 'Nick');
    api.fail = true;
    await user.click(button('Adicionar'));
    expect(await screen.findByText('Falhou de propósito')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Nick');
    await user.click(button('Cancelar'));

    await user.click(button('Remover', card(ALAN.name)));
    await user.click(button('Remover', screen.getByRole('dialog')));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(card(ALAN.name)).toBeInTheDocument();
  });

  it('se a lista não carrega, dá para tentar de novo', async () => {
    const { api, user } = await open(PAGE, (a) => {
      a.hosts = new ApiError('Castelo sem luz', 503) as never;
    });
    expect(await screen.findByText('Castelo sem luz')).toBeInTheDocument();
    api.hosts = [...HOSTS];
    await user.click(button('Tentar de novo'));
    expect(await screen.findByText('2 apresentadores')).toBeInTheDocument();
  });
});

describe('quem apresenta e o seu papel, ao criar a temporada', () => {
  const NEW = `/temporadas/nova?cast=${fixtures.cast.id}`;
  const create = async (user: Awaited<ReturnType<typeof open>>['user'], name = 'Temporada I') => {
    await user.type(screen.getByLabelText('Nome'), name);
    await user.click(button('Criar temporada'));
  };

  it('por padrão, ninguém apresenta', async () => {
    const { api, user } = await open(NEW);
    expect(await screen.findByRole('radio', { name: /^Sem apresentador/ })).toBeChecked();
    await create(user);
    await waitFor(() => expect(sent(api, 'POST', /^\/seasons$/)).toMatchObject({ mode: 'MANUAL', hostId: null }));
    // O papel é do modo Jogador: nas outras, nem aparece nem é enviado.
    expect(screen.queryByRole('group', { name: 'Seu papel' })).not.toBeInTheDocument();
    expect(sent(api, 'POST', /^\/seasons$/)).not.toHaveProperty('humanRole');
  });

  it('escolhe alguém da biblioteca, em qualquer modo', async () => {
    const { api, user } = await open(NEW);
    await user.click(await screen.findByRole('radio', { name: /^CW Claudia Winkleman|Claudia Winkleman/ }));
    await user.click(radio(/^Automática/));
    await create(user);
    await waitFor(() => expect(sent(api, 'POST', /^\/seasons$/)).toMatchObject({ mode: 'AUTOMATIC', hostId: 'host-claudia' }));
  });

  it('cria uma ficha ali mesmo, e ela já fica escolhida', async () => {
    const { api, user } = await open(NEW);
    await user.click(await screen.findByRole('button', { name: 'Criar outro(a)' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo(a) apresentador(a)' });
    expect(button('Adicionar', dialog)).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Nome'), 'Nick Mohammed');
    await user.click(button('Adicionar', dialog));
    expect(await screen.findByRole('radio', { name: /Nick Mohammed/ })).toBeChecked();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await create(user);
    await waitFor(() => expect(sent(api, 'POST', /^\/seasons$/)).toMatchObject({ hostId: 'host-3' }));
  });

  it('com a biblioteca vazia, o atalho do programa adiciona e já escolhe', async () => {
    const { user } = await open(NEW, (a) => {
      a.hosts = [];
    });
    await user.click(await screen.findByRole('button', { name: 'Adicionar Claudia Winkleman' }));
    expect(await screen.findByRole('radio', { name: /Claudia Winkleman/ })).toBeChecked();
  });

  it('se a ficha não é criada, o diálogo continua aberto; sem a lista, dá para tentar de novo', async () => {
    const { api, user } = await open(NEW);
    await user.click(await screen.findByRole('button', { name: 'Criar outro(a)' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nome'), 'Nick');
    api.fail = true;
    await user.click(button('Adicionar', dialog));
    expect(await screen.findByText('Falhou de propósito')).toBeInTheDocument();
    await user.click(button('Cancelar', dialog));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(radio(/^Sem apresentador/)).toBeChecked();
  });

  it('no modo Jogador: Fiel, Traidor(a) ou o sorteio, com a chance de cada elenco', async () => {
    const { api, user } = await open(NEW);
    await user.click(radio(/^Jogador/));
    const role = screen.getByRole('group', { name: 'Seu papel' });
    expect(radio(/^Aleatório/, role)).toBeChecked();
    expect(within(role).getByText(/^Com \d+ jogadores, há (1 Traidor|\d Traidores): \d+% de chance de ser você\.$/)).toBeInTheDocument();
    await user.click(radio(/^Traidor\(a\)/, role));
    await user.type(screen.getByLabelText('Seu nome no jogo'), 'Eu');
    await create(user);
    await waitFor(() => expect(sent(api, 'POST', /^\/seasons$/)).toMatchObject({ mode: 'PLAYER', humanRole: 'TRAITOR' }));
  });

  it('com pouca gente no elenco, a chance ainda não tem número', async () => {
    const { user } = await open('/temporadas/nova');
    await user.click(radio(/^Jogador/));
    expect(screen.getByText('O toque no ombro pode ser o seu, com a mesma chance de qualquer cadeira.')).toBeInTheDocument();
  });
});

describe('na preparação e no meio do jogo', () => {
  type Editable = Snapshot & { state: { season: Season }; details: Season & Record<string, unknown> };
  const copy = (mode: 'automatic' | 'player' | 'manual', test: (s: Snapshot) => boolean, host: Season['host'] = null): Editable => {
    const snapshot = structuredClone(findSnapshot(fixtures.games[mode], test)) as Editable;
    snapshot.state.season.host = host;
    snapshot.details.host = host;
    return snapshot;
  };
  const setup = (s: Snapshot) => s.state.season.status === 'SETUP';
  const at = (snapshot: Snapshot) => open(`/temporadas/${snapshot.details.id}`, (api) => {
    api.snapshot = snapshot;
  });

  it('antes do início, escolher (ou tirar) quem apresenta grava na hora', async () => {
    const { api, user } = await at(copy('automatic', setup, ALAN));
    const panel = screen.getByRole('heading', { name: 'Apresentação' }).closest('section')!;
    expect(await within(panel).findByRole('radio', { name: /Alan Cumming/ })).toBeChecked();
    await user.click(radio(/Claudia Winkleman/, panel));
    await waitFor(() => expect(sent(api, 'PATCH', /^\/seasons\/[^/]+$/)).toEqual({ hostId: 'host-claudia' }));
    await waitFor(() => expect(radio(/^Sem apresentador/, panel)).toBeEnabled());
    await user.click(radio(/^Sem apresentador/, panel));
    await waitFor(() => expect(sent(api, 'PATCH', /^\/seasons\/[^/]+$/)).toEqual({ hostId: null }));
  });

  it('quem já saiu da biblioteca continua na lista da temporada que apresenta', async () => {
    await at(copy('automatic', setup, { id: 'antigo', name: 'Nick Mohammed', imageUrl: null, persona: 'DEADPAN' }));
    expect(await screen.findByRole('radio', { name: /Nick Mohammed/ })).toBeChecked();
    expect(screen.getAllByRole('radio', { name: /Alan Cumming|Claudia Winkleman/ })).toHaveLength(2);
  });

  it('o papel escolhido vai junto com as configurações', async () => {
    const snapshot = copy('player', setup);
    snapshot.details.humanRole = 'FAITHFUL';
    const { api, user } = await at(snapshot);
    const role = screen.getByRole('group', { name: 'Seu papel' });
    expect(radio(/^Fiel/, role)).toBeChecked();
    await user.click(radio(/^Aleatório/, role));
    await user.click(button('Salvar'));
    await waitFor(() => expect(sent(api, 'PATCH', /^\/seasons\/[^/]+$/)).toMatchObject({ humanRole: 'RANDOM' }));
  });

  it('no meio do jogo, o "editar" troca quem apresenta, e só manda o que mudou', async () => {
    const { api, user } = await at(copy('manual', (s) => s.state.season.status === 'IN_PROGRESS', ALAN));
    await user.click(button('editar'));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('radio', { name: /Alan Cumming/ })).toBeChecked();
    // Dentro de um diálogo não se abre outro: as fichas ficam na biblioteca.
    expect(within(dialog).queryByRole('button', { name: 'Criar outro(a)' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Apresentadores' })).toHaveAttribute('href', '/biblioteca/apresentadores');
    await user.click(radio(/Claudia Winkleman/, dialog));
    await user.click(button('Salvar', dialog));
    await waitFor(() => expect(sent(api, 'PATCH', /^\/seasons\/[^/]+$/)).toMatchObject({ hostId: 'host-claudia' }));
  });
});
