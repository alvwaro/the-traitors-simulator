import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayHistory, GameState, Player, SimulationEventRecord } from '../../../domain/models';
import { FakeApi, findSnapshot, fixtures, type Snapshot } from '../../../test/fakeApi';
import { renderApp, settled } from '../../../test/render';
import { leaving, passAct, passActs, scene, tellAll } from '../../../test/stage';

type Moment = Snapshot & { state: GameState; history: { days: DayHistory[]; players: Player[] } };

const TALK = ['PLAYER', 'REACTION'];

/** A história do momento atual (sem as conversas do jogador), como o drama conta. */
function storyOf(s: Moment): SimulationEventRecord[] {
  const today = s.history.days.find((d) => d.day.number === s.state.day);
  return (today?.events ?? []).filter((e) => e.phase === s.state.phase && !TALK.includes(e.kind));
}

/** Quem a mesa redonda de hoje baniu. */
function banishedOf(s: Moment): Player | undefined {
  const table = s.history.days.find((d) => d.day.number === s.state.day)?.roundTables[0];
  return s.history.players.find((p) => p.id === table?.banishedPlayerId);
}

/** Um momento gravado do modo Jogador, com o drama ligado (ou não). */
function moment(test: (s: Moment) => boolean, drama = true): Moment {
  const snapshot = structuredClone(findSnapshot(fixtures.games.player, (s) => test(s as Moment))) as Moment;
  snapshot.state.season.drama = drama;
  return snapshot;
}

/**
 * Café já simulado e sem conversa pendente (a parede de fotos aparece), visto por quem está no jogo,
 * com alguém que não desceu (revelado no meio da história).
 */
const breakfast = (drama = true) =>
  moment((s) => {
    const me = s.state.player;
    return s.state.phase === 'BREAKFAST' && s.state.phaseSimulated && !!me && !me.spectator && !me.canTalk && storyOf(s).findIndex((e) => e.kind === 'MURDER') > 1;
  }, drama);

async function open(snapshot: Snapshot) {
  const api = new FakeApi();
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}`, api);
  await settled();
  return view;
}

const bar = () => screen.queryByRole('group', { name: 'Avançar na história' });
const step = (label: 'Próximo' | 'Mostrar tudo') => within(bar()!).getByRole('button', { name: label });
/** O número ao lado de um rótulo do cabeçalho (prêmio, no castelo, eliminados). */
const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;
const telling = 'A história deste momento ainda não terminou: continue acima';
const murder = () => screen.queryByText(/A porta não abre mais/);
const wall = () => screen.queryByText(/não apareceu\. Foi assassinado/);

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('modo drama (temporada jogável)', () => {
  it('no café, quem desce aparece um de cada vez; a parede, o elenco e o avançar esperam o fim', async () => {
    const snapshot = breakfast();
    const total = storyOf(snapshot).length;
    const { user } = await open(snapshot);
    expect(within(bar()!).getByText(`1 de ${total}`)).toBeInTheDocument();
    expect(murder()).not.toBeInTheDocument();
    expect(wall()).not.toBeInTheDocument();
    expect(screen.getByText(telling)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avançar' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Exibir informações' }));
    expect(screen.getByText('O elenco aparece quando a história deste momento terminar.')).toBeInTheDocument();

    await user.click(step('Próximo'));
    expect(within(bar()!).getByText(`2 de ${total}`)).toBeInTheDocument();

    await user.click(step('Mostrar tudo'));
    expect(bar()).not.toBeInTheDocument();
    expect(murder()).toBeInTheDocument();
    expect(wall()).toBeInTheDocument();
    expect(screen.queryByText(telling)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avançar' })).toBeEnabled();
    expect(screen.queryByText('O elenco aparece quando a história deste momento terminar.')).not.toBeInTheDocument();
  });

  it('sem drama, tudo aparece de uma vez (como sempre foi)', async () => {
    await open(breakfast(false));
    expect(bar()).not.toBeInTheDocument();
    expect(murder()).toBeInTheDocument();
    expect(wall()).toBeInTheDocument();
  });

  it('quem já saiu do jogo também assiste às votações e à saída: cada uma só entra na narrativa depois de vista', async () => {
    const snapshot = moment((s) => s.state.phase === 'ROUND_TABLE' && s.state.phaseSimulated && !s.state.player?.need && !!s.history.days.find((d) => d.day.number === s.state.day)?.roundTables[0]?.banishedPlayerId);
    // Visto por quem já foi eliminado(a): a tela de quem assiste.
    Object.assign(snapshot.state.player!, { spectator: true, isActive: false });
    const story = storyOf(snapshot);
    const firstVote = story.findIndex((e) => e.kind === 'VOTE');
    const votes = story.filter((e) => e.kind === 'VOTE').length;
    const banished = banishedOf(snapshot)!.name;
    const told = () => screen.queryAllByRole('cell', { name: '→' }).length;
    const exit = () => screen.queryByText(/foi banido\(a\) e revelou/);

    const { user } = await open(snapshot);
    // Uma rodada inteira de votos é um passo só (aqui são duas: deu empate).
    expect(within(bar()!).getByText(`1 de ${story.length - votes + 2}`)).toBeInTheDocument();
    for (let i = 0; i < firstVote; i++) await user.click(step('Próximo'));
    expect(scene('A votação')).toBeInTheDocument();
    expect(told()).toBe(0);
    await passAct(user);
    expect(told()).toBe(votes / 2);

    // "Mostrar tudo" não passa por cima da revotação.
    await user.click(step('Mostrar tudo'));
    expect(scene(/^Revotação entre/)).toBeInTheDocument();
    await passAct(user);
    expect(told()).toBe(votes);
    expect(leaving()).toBeInTheDocument();
    expect(exit()).not.toBeInTheDocument();

    await passAct(user);
    expect(exit()).toBeInTheDocument();
    await user.click(step('Mostrar tudo'));
    expect(screen.getByText(`${banished} foi banido(a)`)).toBeInTheDocument();
  });

  it('na mesa, ninguém aparece com X antes da revelação, e o seu cartão não entrega quem saiu', async () => {
    const snapshot = moment((s) => s.state.phase === 'ROUND_TABLE' && s.state.phaseSimulated && s.state.player?.spectator === false && !s.state.player.need && !!banishedOf(s));
    const story = storyOf(snapshot);
    const banished = banishedOf(snapshot)!;
    const me = snapshot.state.player!;
    // Quem vai sair é citado no debate, conversou com você antes do voto e era da sua aliança.
    story[0].text = '{user} cochichou com {user1}.';
    story[0].playerIds = [banished.id, me.playerId];
    const today = snapshot.history.days.find((d) => d.day.number === snapshot.state.day)!;
    today.events.unshift({ ...story[0], id: 'conversa', sequence: 1, kind: 'PLAYER', text: '{user} disse a {user1}: "Confio em você."', playerIds: [me.playerId, banished.id] });
    const before = { role: me.role, alliances: [{ id: 'a1', memberIds: [banished.id] }], record: { hits: 0, misses: 0 } };
    sessionStorage.setItem(`drama-card:${snapshot.details.id}`, JSON.stringify(before));
    Object.assign(me, { alliances: [], record: { hits: 1, misses: 0 } });

    const { user } = await open(snapshot);
    const nothingGivenAway = () => {
      expect(screen.queryByTitle(`${banished.name} · Banido(a)`)).not.toBeInTheDocument();
      expect(screen.getByText('Sua aliança:')).toBeInTheDocument();
      expect(screen.queryByText(/Acusações certeiras/)).not.toBeInTheDocument();
    };
    while (!leaving()) {
      nothingGivenAway();
      await (bar() ? user.click(step('Próximo')) : passAct(user));
    }
    nothingGivenAway();
    await passAct(user);
    expect(screen.getAllByTitle(`${banished.name} · Banido(a)`).length).toBeGreaterThan(0);
    // O que veio antes continua como era: no debate e na sua conversa, ainda sem X.
    for (const line of [/cochichou com/, /"Confio em você\."/]) {
      const said = screen.getByText(line, { selector: 'p' }).closest('article, div')!;
      expect(within(said as HTMLElement).queryByTitle(`${banished.name} · Banido(a)`)).not.toBeInTheDocument();
      expect(within(said as HTMLElement).getByTitle(banished.name)).toBeInTheDocument();
    }

    if (bar()) await user.click(step('Mostrar tudo'));
    expect(screen.queryByText('Sua aliança:')).not.toBeInTheDocument();
    expect(screen.getByText(/Acusações certeiras/)).toBeInTheDocument();
  });

  it('sem drama, as falas de antes da revelação também ficam sem X', async () => {
    const snapshot = moment((s) => s.state.phase === 'ROUND_TABLE' && s.state.phaseSimulated && s.state.player?.spectator === false && !s.state.player.need && !!banishedOf(s), false);
    const story = storyOf(snapshot);
    const banished = banishedOf(snapshot)!;
    story[0].text = '{user} pediu a palavra.';
    story[0].playerIds = [banished.id];
    const { user } = await open(snapshot);
    await passActs(user);
    const said = screen.getByText(/pediu a palavra/, { selector: 'p' }).closest('article, div') as HTMLElement;
    expect(within(said).getByTitle(banished.name)).toBeInTheDocument();
    expect(screen.getAllByTitle(`${banished.name} · Banido(a)`).length).toBeGreaterThan(0);
  });

  it('quando é você quem sai, o aviso espera a história contar', async () => {
    for (const phase of ['ROUND_TABLE', 'TRAITORS_MEETING']) {
      const snapshot = moment((s) => {
        const me = s.history.players.find((p) => p.id === s.state.player?.playerId);
        return s.state.phase === phase && s.state.phaseSimulated && !!s.state.player?.spectator && me?.eliminatedDayId === s.history.days.find((d) => d.day.number === s.state.day)?.day.id;
      });
      const { user, unmount } = await open(snapshot);
      const warning = () => screen.queryByText(/Agora assiste ao resto da temporada/);
      expect(bar()).toBeInTheDocument();
      expect(warning()).not.toBeInTheDocument();
      await tellAll(user);
      expect(warning()).toBeInTheDocument();
      unmount();
    }
  });

  it('antes de descer para o café, o elenco não entrega a vítima da noite (o traidor sabe quem matou)', async () => {
    for (const role of ['FAITHFUL', 'TRAITOR'] as const) {
      const snapshot = moment((s) => s.state.phase === 'BREAKFAST' && !s.state.phaseSimulated);
      snapshot.state.player!.role = role;
      const yesterday = snapshot.history.days.find((d) => d.day.number === snapshot.state.day! - 1)!.day.id;
      const victim = snapshot.history.players.find((p) => p.status === 'MURDERED' && p.eliminatedDayId === yesterday)!;
      const { user, unmount } = await open(snapshot);
      await user.click(screen.getByRole('button', { name: 'Exibir informações' }));
      expect(screen.queryAllByTitle(`${victim.name} · Assassinado(a)`)).toHaveLength(role === 'TRAITOR' ? 1 : 0);
      expect(screen.queryAllByTitle(victim.name)).toHaveLength(role === 'TRAITOR' ? 0 : 1);
      unmount();
    }
  });

  it('a sua escolha (o desempate) só aparece depois de ver todos os votos', async () => {
    const { user } = await open(moment((s) => s.state.player?.need === 'REVOTE' && storyOf(s).length > 1));
    const choice = () => screen.queryByText('Sua vez: faça a sua escolha acima');
    expect(screen.getByText(telling)).toBeInTheDocument();
    expect(choice()).not.toBeInTheDocument();
    await user.click(step('Mostrar tudo'));
    expect(scene('A votação')).toBeInTheDocument();
    expect(choice()).not.toBeInTheDocument();
    await passAct(user);
    expect(choice()).toBeInTheDocument();
  });

  it('o progresso fica guardado: recarregar a página não volta ao começo', async () => {
    const snapshot = breakfast();
    const first = await open(snapshot);
    await first.user.click(step('Próximo'));
    await first.user.click(step('Próximo'));
    first.unmount();
    await open(snapshot);
    expect(within(bar()!).getByText(`3 de ${storyOf(snapshot).length}`)).toBeInTheDocument();
  });

  it('o placar do topo não entrega o que a história ainda vai contar', async () => {
    const snapshot = breakfast();
    const { prizePot } = snapshot.state;
    const active = snapshot.state.activePlayers.length;
    const eliminated = snapshot.state.eliminatedPlayers.length;
    const key = `drama-score:${snapshot.details.id}`;
    // O último placar que o jogador viu inteiro: antes da noite, com a vítima ainda no castelo.
    sessionStorage.setItem(key, JSON.stringify({ prizePot, active: active + 1, eliminated: eliminated - 1 }));
    const { user } = await open(snapshot);
    expect(stat('No castelo')).toBe(String(active + 1));
    expect(stat('Eliminados')).toBe(String(eliminated - 1));

    await user.click(step('Mostrar tudo'));
    expect(stat('No castelo')).toBe(String(active));
    expect(stat('Eliminados')).toBe(String(eliminated));
    expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual({ prizePot, active, eliminated });
  });

  it('do convite do café até o fim da história, o placar segue o que você já viu', async () => {
    const before = moment((s) => s.state.phase === 'BREAKFAST' && !s.state.phaseSimulated);
    const after = moment((s) => s.details.id === before.details.id && s.state.day === before.state.day && s.state.phase === 'BREAKFAST' && s.state.phaseSimulated && !s.state.player?.canTalk);
    const { prizePot } = after.state;
    const active = after.state.activePlayers.length;
    const eliminated = after.state.eliminatedPlayers.length;
    sessionStorage.setItem(`drama-score:${before.details.id}`, JSON.stringify({ prizePot, active: active + 1, eliminated: eliminated - 1 }));
    const api = new FakeApi();
    api.snapshot = before;
    const { user } = renderApp(`/temporadas/${before.details.id}`, api);
    await settled();
    // Antes de descer para o café, a morte da noite ainda não aparece no topo.
    expect(stat('No castelo')).toBe(String(active + 1));

    api.snapshot = after;
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByRole('group', { name: 'Avançar na história' });
    expect(stat('No castelo')).toBe(String(active + 1));
    await user.click(step('Mostrar tudo'));
    expect(stat('No castelo')).toBe(String(active));
    expect(stat('Eliminados')).toBe(String(eliminated));
  });

  it('placar guardado com defeito: mostra o de agora', async () => {
    const snapshot = breakfast();
    const live = String(snapshot.state.activePlayers.length);
    for (const junk of ['{"active": "muitos"}', '{quebrado']) {
      sessionStorage.setItem(`drama-score:${snapshot.details.id}`, junk);
      const view = await open(snapshot);
      expect(stat('No castelo')).toBe(live);
      view.unmount();
    }
  });

  it('sem armazenamento (aba privada, bloqueio), o drama segue só na memória', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    const snapshot = breakfast();
    const { user } = await open(snapshot);
    await user.click(step('Próximo'));
    expect(within(bar()!).getByText(`2 de ${storyOf(snapshot).length}`)).toBeInTheDocument();
  });
});
