import type { SeasonPlan } from '@traitors/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { EditionsGuide, SeasonDetails } from '../../../domain/models';
import { ApiError } from '../../../services/http/HttpClient';
import { FakeApi, findSnapshot, fixtures, type Snapshot } from '../../../test/fakeApi';
import { renderApp, settled } from '../../../test/render';

type Patch = { missionPool: string; plan: SeasonPlan };

const program = (pool: string) => (fixtures.editions as EditionsGuide).editions.find((e) => e.pool === pool)!.missions.filter((m) => m.kind === 'REGULAR');
const seasonPath = /^\/seasons\/[^/]+$/;
const patches = (api: FakeApi) => api.calls.filter((c) => c.method === 'PATCH' && seasonPath.test(c.path)).map((c) => c.body as Patch);
/** O último roteiro gravado (espera a gravação, que sai um pouco depois da mudança). */
async function saved(api: FakeApi, count = 1): Promise<Patch> {
  await waitFor(() => expect(patches(api).length).toBeGreaterThanOrEqual(count));
  return patches(api).at(-1)!;
}
/** Espera o último roteiro gravado ficar assim (numa máquina lenta, mudanças seguidas saem em mais de uma gravação). */
const savedPlan = (api: FakeApi, expected: Partial<SeasonPlan>) => waitFor(() => expect(patches(api).at(-1)?.plan).toMatchObject(expected));

const inSetup = (list: Snapshot[]) => structuredClone(findSnapshot(list, (s) => s.state.season.status === 'SETUP'));

async function openSetup(mode: 'manual' | 'automatic' | 'player' = 'automatic', plan?: Partial<SeasonPlan> & { pool?: string }, api = new FakeApi()) {
  const snapshot = inSetup(fixtures.games[mode]);
  const details = snapshot.details as unknown as SeasonDetails;
  const { pool, ...changes } = plan ?? {};
  Object.assign(details, { plan: { ...details.plan, ...changes }, ...(pool ? { missionPool: pool } : {}) });
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}`, api);
  await settled();
  return { ...view, api };
}

const missions = () => screen.findByRole('region', { name: 'Missões' });
const dynamics = () => screen.getByRole('region', { name: 'Poderes e dinâmicas' });
const names = (region: HTMLElement) => within(region).getAllByRole('button', { name: /^Tirar (?!todas)/ }).map((b) => b.getAttribute('aria-label')!.replace('Tirar ', ''));

describe('missões, poderes e dinâmicas de uma temporada em preparação', () => {
  it('têm uma área só delas, fora das configurações; a temporada manual não tem', async () => {
    const view = await openSetup();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 5)).toEqual(['Elenco', 'Trazer jogadores', 'Apresentação', 'Configurações da temporada', 'Missões, poderes e dinâmicas']);
    const settings = screen.getByRole('heading', { name: 'Configurações da temporada' }).closest('section')!;
    expect(within(settings).queryByText(/Perdão|desistências|Escudo misterioso|Temporada do programa/i)).not.toBeInTheDocument();
    expect(names(await missions())).toEqual(program('US_S3').map((m) => m.name));
    expect(names(dynamics())).toEqual(['O Poder do Vidente', 'O Poder do Perdão', 'A Noite dos Caixões', 'A Tentação', 'Segredos Revelados', 'A Confissão', 'Desistências']);
    expect(patches(view.api)).toHaveLength(0);
    view.unmount();

    await openSetup('manual');
    expect(screen.queryByRole('heading', { name: 'Missões, poderes e dinâmicas' })).not.toBeInTheDocument();
  });

  it('adiciona missão por missão, com busca e filtro, e grava cada mudança', async () => {
    const { api, user } = await openSetup();
    await user.click(within(await missions()).getByRole('button', { name: 'Adicionar missão' }));
    const dialog = screen.getByRole('dialog');
    const search = within(dialog).getByRole('searchbox', { name: 'Buscar missão' });
    expect(within(dialog).getByText('70 missões')).toBeInTheDocument();

    // Sem acento, em qualquer ordem, no nome ou na descrição.
    await user.type(search, 'VIME homens');
    expect(within(dialog).getByText('2 missões')).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Mostrar missões de' }), 'US_S1');
    expect(within(dialog).getByText('1 missão')).toBeInTheDocument();
    const add = within(dialog).getByRole('button', { name: 'Adicionar Os Homens de Vime (EUA T1)' });
    await user.click(add);
    // A janela continua aberta e o mesmo botão desfaz.
    expect(add).toHaveAccessibleName('Tirar Os Homens de Vime (EUA T1)');
    expect(add).toHaveFocus();
    expect(within(dialog).getByText('Na temporada')).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'zzz');
    expect(within(dialog).getByText('Nenhuma missão com esse texto')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Pronto' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    expect(names(await missions())).toEqual([...program('US_S3').map((m) => m.name), 'Os Homens de Vime']);
    const body = await saved(api);
    expect(body.plan.missions).toEqual([...program('US_S3'), { id: 'US_S1/wicker-men' }].map((m) => ({ missionId: m.id, shields: 'SEASON' })));
    expect(await screen.findByText('Mudanças salvas')).toBeInTheDocument();
    expect(screen.getByText(/10 missões escolhidas, 7 dinâmicas/)).toBeInTheDocument();
  });

  it('cada missão tem os próprios escudos e a própria posição; tirar passa o foco para a linha seguinte', async () => {
    const { api, user } = await openSetup();
    const region = await missions();
    const [first, second, third] = program('US_S3');
    await user.selectOptions(within(region).getByRole('combobox', { name: `Escudos de ${second.name}` }), 'SECRET');
    // Quem não dá escudo não tem o que escolher.
    expect(within(region).queryByRole('combobox', { name: `Escudos de ${third.name}` })).not.toBeInTheDocument();
    await user.click(within(region).getByRole('button', { name: `Subir ${second.name}` }));
    expect(within(region).getByText(`${second.name}: posição 1 de 9`)).toBeInTheDocument();
    // Na ponta, o botão não faz nada, mas não perde o foco.
    const up = within(region).getByRole('button', { name: `Subir ${second.name}` });
    expect(up).toHaveAttribute('aria-disabled', 'true');
    await user.click(up);
    await user.click(within(region).getByRole('button', { name: `Descer ${first.name}` }));
    await user.click(within(region).getByRole('button', { name: `Tirar ${third.name}` }));
    expect(within(region).getByRole('button', { name: `Tirar ${first.name}` })).toHaveFocus();
    expect(names(region).slice(0, 2)).toEqual([second.name, first.name]);

    const others = [first, ...program('US_S3').slice(3)].map((m) => ({ missionId: m.id, shields: 'SEASON' as const }));
    await savedPlan(api, { missions: [{ missionId: second.id, shields: 'SECRET' }, ...others] });
  });

  it('a ordem pode ser sorteada e a final, escolhida', async () => {
    const { api, user } = await openSetup();
    const region = await missions();
    await user.click(within(region).getByRole('checkbox', { name: 'Sortear a ordem' }));
    expect(within(region).getByText(/9 missões, em ordem sorteada/)).toBeInTheDocument();
    expect(within(region).queryByRole('button', { name: /^Subir/ })).not.toBeInTheDocument();
    const finale = within(region).getByRole('combobox', { name: 'Missão final' });
    expect(finale).toHaveDisplayValue('A do programa: O Dia do Juízo Final');
    await user.selectOptions(finale, 'US_S1/loch-glass');
    await savedPlan(api, { missions: null, shuffled: true, finaleId: 'US_S1/loch-glass' });
    await user.selectOptions(finale, '');
    await savedPlan(api, { missions: null, shuffled: true, finaleId: null });
  });

  it('dá para montar do zero: sem nenhuma missão, nada é gravado e o jogo não começa', async () => {
    const { api, user } = await openSetup();
    const region = await missions();
    await user.click(within(region).getByRole('button', { name: 'Tirar todas' }));
    // Nada tinha sido montado à mão: não há o que perder, então não pergunta.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(region).getByText('Nenhuma missão na lista')).toBeInTheDocument();
    const start = screen.getByRole('button', { name: 'Abrir os portões' });
    expect(start).toBeDisabled();
    expect(within(start.parentElement!).getByText('Falta escolher uma missão')).toBeInTheDocument();

    await user.click(within(region).getByRole('button', { name: 'Adicionar missão' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Adicionar As Ovelhas (Reino Unido T1)' }));
    await user.click(screen.getByRole('button', { name: 'Pronto' }));
    expect(start).toBeEnabled();
    expect((await saved(api)).plan.missions).toEqual([{ missionId: 'UK_S1/sheep', shields: 'SEASON' }]);
    expect(patches(api)).toHaveLength(1);

    // Tirar a última devolve o foco ao "adicionar"; agora há uma lista própria, e voltar ao programa não a perde sem perguntar.
    await user.click(within(region).getByRole('button', { name: 'Voltar às do programa' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    expect(names(region)).toEqual(['As Ovelhas']);
    await user.click(within(region).getByRole('button', { name: 'Tirar As Ovelhas' }));
    expect(within(region).getByRole('button', { name: 'Adicionar missão' })).toHaveFocus();
    await user.click(within(region).getByRole('button', { name: 'Voltar às do programa' }));
    expect(names(region)).toHaveLength(9);
    expect((await saved(api, 2)).plan.missions).toBeNull();
  });

  it('trocar a temporada do programa troca as missões e a final, mas pergunta se houver algo montado à mão', async () => {
    const { api, user } = await openSetup();
    const region = await missions();
    const base = screen.getByRole('combobox', { name: 'Temporada do programa' });
    await user.selectOptions(base, 'UK_S2');
    expect(names(region)).toEqual(program('UK_S2').map((m) => m.name));
    // Saem as dinâmicas que só a outra tinha; as de todas continuam.
    expect(names(dynamics())).toEqual(['O Poder do Perdão', 'A Tentação', 'Segredos Revelados', 'A Confissão', 'Desistências']);
    expect(await saved(api)).toMatchObject({ missionPool: 'UK_S2', plan: { missions: null, finaleId: null } });

    await user.click(within(region).getByRole('button', { name: `Tirar ${program('UK_S2')[0].name}` }));
    await user.selectOptions(base, 'US_S4');
    let dialog = screen.getByRole('dialog', { name: 'Trocar a temporada do programa?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(base).toHaveValue('UK_S2');
    expect(names(region)).toHaveLength(program('UK_S2').length - 1);

    await user.selectOptions(base, 'US_S4');
    dialog = screen.getByRole('dialog', { name: 'Trocar a temporada do programa?' });
    await user.click(within(dialog).getByRole('button', { name: 'Trocar' }));
    expect(names(region)).toEqual(program('US_S4').map((m) => m.name));
    await waitFor(() => expect(patches(api).at(-1)).toMatchObject({ missionPool: 'US_S4', plan: { missions: null } }));
  });

  it('uma lista longa começa recolhida, e a missão que passa do fim não some', async () => {
    const all = program('MIX');
    const { user } = await openSetup('automatic', { pool: 'MIX', shuffled: false });
    const region = await missions();
    expect(names(region)).toHaveLength(12);
    await user.click(within(region).getByRole('button', { name: `Descer ${all[11].name}` }));
    expect(names(region)).toHaveLength(all.length);
    expect(names(region)[12]).toBe(all[11].name);
    await user.click(within(region).getByRole('button', { name: 'Mostrar só as 12 primeiras' }));
    expect(names(region)).toHaveLength(12);
    await user.click(within(region).getByRole('button', { name: `Mostrar as ${all.length} missões` }));
    expect(names(region)).toHaveLength(all.length);
  });

  it('adiciona, ajusta e tira dinâmica por dinâmica', async () => {
    const { api, user } = await openSetup();
    const region = await missions();
    expect(within(region).getByRole('combobox', { name: 'Escudos de As Gaiolas' })).toHaveDisplayValue('Padrão: expostos');
    expect(within(region).getByRole('combobox', { name: 'Escudos de A Pólvora' })).toHaveDisplayValue('Padrão: só o público vê');
    await user.click(within(dynamics()).getByRole('button', { name: 'Adicionar dinâmica' }));
    // Só o que ainda não está na temporada (os cômodos têm a própria área).
    const dialog = screen.getByRole('dialog', { name: 'Adicionar dinâmica' });
    expect(within(dialog).getAllByRole('button', { name: /^Adicionar/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Adicionar Escudo Misterioso', 'Adicionar Convidado Surpresa', 'Adicionar Rivalidade Mortal']);
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar Escudo Misterioso' }));
    expect(within(dialog).getByRole('button', { name: 'Tirar Escudo Misterioso' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Pronto' }));

    // A chance vale para as missões que seguem a regra da temporada.
    const shields = within(region).getByRole('combobox', { name: 'Escudos de As Gaiolas' });
    expect(shields).toHaveDisplayValue('Padrão: 25% em segredo');
    const chance = within(dynamics()).getByRole('slider', { name: 'Chance em cada missão' });
    fireEvent.change(chance, { target: { value: '60' } });
    expect(shields).toHaveDisplayValue('Padrão: 60% em segredo');
    await user.click(within(dynamics()).getByRole('button', { name: 'Tirar O Poder do Perdão' }));
    expect(within(dynamics()).getByRole('button', { name: 'Tirar A Noite dos Caixões' })).toHaveFocus();

    await waitFor(() => expect(patches(api).at(-1)?.plan.dynamics).toMatchObject({ HIDDEN_SHIELDS: { chance: 60 } }));
    const { plan } = patches(api).at(-1)!;
    expect(plan.dynamics).not.toHaveProperty('PARDON');
    expect(plan.missions).toBeNull();

    // Com todas na temporada, o catálogo diz isso em vez de abrir vazio.
    await user.click(within(dynamics()).getByRole('button', { name: 'Adicionar dinâmica' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Adicionar O Poder do Perdão' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Adicionar Convidado Surpresa' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Adicionar Rivalidade Mortal' }));
    await user.keyboard('{Escape}');
    // A rivalidade entra com a chance padrão: metade das mesas redondas.
    expect(within(dynamics()).getByRole('slider', { name: 'Chance em cada mesa redonda' })).toHaveValue('50');
    await user.click(within(dynamics()).getByRole('button', { name: 'Adicionar dinâmica' }));
    expect(within(screen.getByRole('dialog')).getByText('Todas já estão na temporada')).toBeInTheDocument();
  });

  it('sem nenhuma dinâmica, sobra só o jogo de sempre', async () => {
    const { user } = await openSetup('automatic', { dynamics: { PARDON: {} } });
    await missions();
    await user.click(within(dynamics()).getByRole('button', { name: 'Tirar O Poder do Perdão' }));
    expect(within(dynamics()).getByText(/^Nenhuma: só as missões/)).toBeInTheDocument();
    expect(within(dynamics()).getByRole('button', { name: 'Adicionar dinâmica' })).toHaveFocus();
  });

  it('os cômodos do castelo têm a própria área no modo Jogador, com as trocas e as dicas', async () => {
    const { api, user } = await openSetup('player');
    await missions();
    const rooms = () => screen.getByRole('heading', { name: 'Cômodos do castelo' }).closest('section')!;
    const toggle = within(rooms()).getByRole('checkbox', { name: /^Andar pelos cômodos/ });
    if (!(toggle as HTMLInputElement).checked) await user.click(toggle);
    expect(within(dynamics()).queryByText('Cômodos do Castelo')).not.toBeInTheDocument();
    fireEvent.change(within(rooms()).getByRole('slider', { name: 'Trocas de cômodo por momento' }), { target: { value: '3' } });
    const hints = within(rooms()).getByRole('checkbox', { name: /^Dicas da porta/ });
    expect(hints).toBeChecked();
    await user.click(hints);
    await waitFor(() => expect(patches(api).at(-1)?.plan.dynamics.ROOMS).toEqual({ moves: 3, hints: false }));
    await user.click(toggle);
    await waitFor(() => expect(patches(api).at(-1)?.plan.dynamics).not.toHaveProperty('ROOMS'));
  });

  it('o banco de personagens aparece com o Convidado Surpresa e é guardado de uma vez', async () => {
    const { api, user } = await openSetup('automatic');
    await missions();
    expect(screen.queryByRole('heading', { name: 'Banco de personagens' })).not.toBeInTheDocument();
    await user.click(within(dynamics()).getByRole('button', { name: 'Adicionar dinâmica' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Adicionar Convidado Surpresa' }));
    await user.click(screen.getByRole('button', { name: 'Pronto' }));

    const bank = screen.getByRole('heading', { name: 'Banco de personagens' }).closest('section')!;
    expect(await within(bank).findByText('O banco está vazio')).toBeInTheDocument();
    await user.click(within(bank).getByRole('button', { name: 'Escolher personagens' }));
    const dialog = screen.getByRole('dialog', { name: 'Banco de personagens' });
    const inCast = new Set((api.snapshot.details as unknown as SeasonDetails).players.map((p) => p.characterId));
    const free = (fixtures.characters as unknown as { id: string; name: string }[]).find((c) => !inCast.has(c.id))!;
    await user.type(within(dialog).getByRole('searchbox'), free.name);
    await user.click(within(dialog).getAllByRole('button', { name: (name) => name.includes(free.name) })[0]);
    await user.click(within(dialog).getByRole('button', { name: 'Guardar banco (1)' }));
    await waitFor(() => expect(patches(api).some((p) => JSON.stringify(p) === JSON.stringify({ reserveIds: [free.id] }))).toBe(true));
  });
});

describe('gravação das mudanças', () => {
  /** A API gravada, com cada gravação da temporada parada até alguém liberar. */
  class SlowApi extends FakeApi {
    waiting: { release: () => void; fail: () => void }[] = [];

    override async patch<T>(path: string, body: unknown): Promise<T> {
      this.calls.push({ method: 'PATCH', path, body });
      await new Promise<void>((resolve, reject) => {
        this.waiting.push({ release: resolve, fail: () => reject(new ApiError('Sem conexão', 503)) });
      });
      return this.snapshot.details as T;
    }
  }

  it('se der erro, avisa e volta ao que estava gravado', async () => {
    const api = new SlowApi();
    const { user } = await openSetup('automatic', undefined, api);
    const region = await missions();
    await user.click(within(region).getByRole('button', { name: 'Tirar As Gaiolas' }));
    expect(names(region)).toHaveLength(8);
    await waitFor(() => expect(api.waiting).toHaveLength(1));
    api.waiting[0].fail();
    expect(await screen.findByText('Sem conexão')).toBeInTheDocument();
    expect(names(region)).toHaveLength(9);
    expect(screen.getByText('Cada mudança é salva na hora')).toBeInTheDocument();
  });

  it('abrir os portões espera a última mudança ser gravada', async () => {
    const api = new SlowApi();
    const { user } = await openSetup('automatic', undefined, api);
    const started = () => api.calls.some((c) => c.method === 'POST' && c.path.endsWith('/start'));
    await user.click(within(await missions()).getByRole('button', { name: 'Tirar As Gaiolas' }));
    await user.click(screen.getByRole('button', { name: 'Abrir os portões' }));
    await waitFor(() => expect(api.waiting).toHaveLength(1));
    expect(started()).toBe(false);
    api.waiting[0].release();
    await waitFor(() => expect(started()).toBe(true));
  });

  it('se a gravação falhar, os portões não abrem', async () => {
    const api = new SlowApi();
    const { user } = await openSetup('automatic', undefined, api);
    await user.click(within(await missions()).getByRole('button', { name: 'Tirar As Gaiolas' }));
    await user.click(screen.getByRole('button', { name: 'Abrir os portões' }));
    await waitFor(() => expect(api.waiting).toHaveLength(1));
    api.waiting[0].fail();
    expect(await screen.findByText('Sem conexão')).toBeInTheDocument();
    expect(api.calls.some((c) => c.path.endsWith('/start'))).toBe(false);
  });

  it('uma gravação de cada vez: a mudança feita no meio sai depois, mesmo se a primeira falhar', async () => {
    const api = new SlowApi();
    const { user } = await openSetup('automatic', undefined, api);
    const region = await missions();
    await user.click(within(region).getByRole('button', { name: 'Tirar As Gaiolas' }));
    await waitFor(() => expect(api.waiting).toHaveLength(1));
    await user.click(within(region).getByRole('button', { name: 'Tirar Os Retratos' }));
    expect(api.waiting).toHaveLength(1);
    api.waiting[0].fail();
    await waitFor(() => expect(api.waiting).toHaveLength(2));
    expect(patches(api).at(-1)?.plan.missions).toHaveLength(7);
    api.waiting[1].release();
    expect(await screen.findByText('Mudanças salvas')).toBeInTheDocument();
    expect(names(region)).toHaveLength(7);
  });

  it('desfazer antes de gravar não grava nada', async () => {
    const { api } = await openSetup();
    const order = within(await missions()).getByRole('checkbox', { name: 'Sortear a ordem' });
    fireEvent.click(order);
    fireEvent.click(order);
    expect(await screen.findByText('Mudanças salvas')).toBeInTheDocument();
    expect(patches(api)).toHaveLength(0);
  });

  it('sair da página logo depois de mudar algo não perde a mudança', async () => {
    const { api, user, unmount } = await openSetup();
    await user.click(within(await missions()).getByRole('button', { name: 'Tirar As Gaiolas' }));
    unmount();
    expect(patches(api).at(-1)?.plan.missions).toHaveLength(8);
  });

  it('se o catálogo não carregar, as dinâmicas continuam ali e dá para tentar de novo', async () => {
    class NoGuide extends FakeApi {
      broken = true;

      override get<T>(path: string, query?: Record<string, string | undefined>): Promise<T> {
        return path === '/editions' && this.broken ? Promise.reject(new ApiError('Guia fora do ar', 503)) : super.get<T>(path, query);
      }
    }
    const api = new NoGuide();
    const { user } = await openSetup('automatic', undefined, api);
    expect(await screen.findByText('Guia fora do ar')).toBeInTheDocument();
    expect(names(dynamics())).toHaveLength(7);
    api.broken = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(names(await missions())).toHaveLength(9);
  });
});
