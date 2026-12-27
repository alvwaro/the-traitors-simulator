import { planFrom, type SeasonPlan } from '@traitors/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FakeApi, findSnapshot, fixtures, type Snapshot } from '../../test/fakeApi';
import { renderApp, settled } from '../../test/render';

const sent = (api: FakeApi, method: string, path: RegExp) => api.calls.filter((c) => c.method === method && path.test(c.path)).at(-1)?.body;
const fetchedLibrary = (api: FakeApi) => api.calls.some((c) => c.method === 'GET' && c.path === '/characters');
const characters = fixtures.characters as unknown as { id: string; name: string }[];

async function openSetup(snapshot: Snapshot) {
  const api = new FakeApi();
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}`, api);
  await settled();
  return { ...view, api };
}

describe('preparação da temporada', () => {
  it('a biblioteca só é carregada e listada quando "trazer jogadores" é aberto, com busca pelo nome', async () => {
    const { api, user } = await openSetup(structuredClone(findSnapshot(fixtures.games.automatic, (s) => s.state.season.status === 'SETUP')));
    const recruit = screen.getByRole('heading', { name: 'Trazer jogadores' }).closest('section')!;
    expect(fetchedLibrary(api)).toBe(false);
    expect(within(recruit).queryByRole('tab')).not.toBeInTheDocument();

    await user.click(within(recruit).getByRole('button', { name: 'Ver personagens' }));
    await waitFor(() => expect(fetchedLibrary(api)).toBe(true));
    const search = await within(recruit).findByRole('searchbox', { name: 'Buscar personagem pelo nome' });
    await user.type(search, 'ninguem-tem-esse-nome');
    expect(within(recruit).getByText('Ninguém com esse nome')).toBeInTheDocument();

    await user.click(within(recruit).getByRole('button', { name: 'Esconder' }));
    expect(within(recruit).queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('as configurações ficam embaixo do elenco, sem o que agora é das missões e dinâmicas', async () => {
    const { api, user } = await openSetup(structuredClone(findSnapshot(fixtures.games.player, (s) => s.state.season.status === 'SETUP')));
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.indexOf('Elenco')).toBeLessThan(headings.indexOf('Configurações da temporada'));

    const box = (name: string) => screen.getByRole('heading', { name }).closest('section')!;
    const settings = box('Configurações da temporada');
    // As caixas são irmãs na mesma coluna: nenhuma tem largura própria.
    expect(settings.parentElement).toBe(box('Elenco').parentElement);
    expect(settings.parentElement).toBe(box('Missões, poderes e dinâmicas').parentElement);
    fireEvent.change(within(settings).getByRole('slider', { name: 'Loucura' }), { target: { value: '45' } });
    fireEvent.change(within(settings).getByRole('slider', { name: 'Conversas por momento' }), { target: { value: '4' } });
    await user.click(within(settings).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(sent(api, 'PATCH', /^\/seasons\/[^/]+$/)).toMatchObject({ chaos: 45, interactionLimit: 4 }));
    // Salvar as configurações não regrava o roteiro (ele tem a própria gravação).
    expect(sent(api, 'PATCH', /^\/seasons\/[^/]+$/)).not.toHaveProperty('plan');
  });

  it('ao passar a temporada manual para automática, avisa que as missões aparecem depois de salvar', async () => {
    const { user } = await openSetup(structuredClone(findSnapshot(fixtures.games.manual, (s) => s.state.season.status === 'SETUP')));
    const hint = 'Salve para escolher as missões, os poderes e as dinâmicas.';
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Automática/ }));
    expect(screen.getByText(hint)).toBeInTheDocument();
  });

  it('na criação, os avulsos começam recolhidos e as escolhas continuam valendo depois de esconder', async () => {
    const api = new FakeApi();
    const { user } = renderApp('/temporadas/nova', api);
    await settled();
    expect(fetchedLibrary(api)).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Ver personagens' }));
    const first = await screen.findByRole('button', { name: (name) => name.includes(characters[0].name) });
    await user.click(first);
    await user.click(screen.getByRole('button', { name: 'Esconder' }));
    expect(screen.getByText(/Personagens avulsos da biblioteca · 1 escolhido/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Automática/ }));
    await user.type(screen.getByLabelText('Nome'), 'Com perdão');
    await user.click(screen.getByRole('button', { name: 'Criar temporada' }));
    await waitFor(() => expect(sent(api, 'POST', /^\/seasons$/)).toMatchObject({ mode: 'AUTOMATIC', missionPool: 'US_S3', plan: planFrom('US_S3'), characterIds: [characters[0].id] }));
  });

  it('na criação, as missões e dinâmicas começam recolhidas e vão junto com a temporada', async () => {
    const api = new FakeApi();
    const { user } = renderApp(`/temporadas/nova?cast=${fixtures.cast.id}`, api);
    await settled();
    expect(screen.queryByRole('heading', { name: 'Missões, poderes e dinâmicas' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Jogador/ }));
    expect(screen.getByText(/^Tudo como no programa\./)).toBeInTheDocument();
    expect(api.calls.some((c) => c.path === '/editions')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Personalizar' }));
    await user.click(await screen.findByRole('button', { name: 'Tirar As Gaiolas' }));
    await user.click(screen.getByRole('checkbox', { name: /^Andar pelos cômodos/ }));
    await user.click(screen.getByRole('button', { name: 'Esconder' }));
    expect(screen.getByText(/^Do seu jeito: 8 missões escolhidas, 7 dinâmicas\./)).toBeInTheDocument();

    // Os cômodos só existem no modo Jogador: na automática, não vão.
    await user.click(screen.getByRole('radio', { name: /^Automática/ }));
    await user.type(screen.getByLabelText('Nome'), 'Do meu jeito');
    await user.click(screen.getByRole('button', { name: 'Criar temporada' }));
    await waitFor(() => expect(sent(api, 'POST', /^\/seasons$/)).toBeDefined());
    const { plan } = sent(api, 'POST', /^\/seasons$/) as { plan: SeasonPlan };
    expect(plan.missions).toHaveLength(8);
    expect(plan.dynamics).toEqual(planFrom('US_S3').dynamics);
  });

  it('na criação, sem nenhuma missão não dá para criar', async () => {
    const { user } = renderApp(`/temporadas/nova?cast=${fixtures.cast.id}`);
    await settled();
    await user.click(screen.getByRole('radio', { name: /^Automática/ }));
    await user.type(screen.getByLabelText('Nome'), 'Vazia');
    await user.click(screen.getByRole('button', { name: 'Personalizar' }));
    await user.click(await screen.findByRole('button', { name: 'Tirar todas' }));
    expect(screen.getByRole('button', { name: 'Criar temporada' })).toBeDisabled();
    expect(screen.getByText('Falta escolher uma missão')).toBeInTheDocument();
    // A temporada manual não usa missões do programa: ali não falta nada.
    await user.click(screen.getByRole('radio', { name: /^Manual/ }));
    expect(screen.getByRole('button', { name: 'Criar temporada' })).toBeEnabled();
  });
});
