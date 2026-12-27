import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Player, PlayerView } from '../../../domain/models';
import { FakeApi, findSnapshot, fixtures, type Snapshot } from '../../../test/fakeApi';
import { renderApp, settled } from '../../../test/render';

type Moment = Snapshot & { state: { activePlayers: Player[]; player: PlayerView } };

/** Um momento do modo Jogador em que dá para conversar (fora da torre), com o jogador ajustado pelo teste. */
function moment(change: (me: PlayerView, others: Player[]) => Partial<PlayerView>): Moment {
  const base = structuredClone(findSnapshot(fixtures.games.player, (s) => !!s.state.player && (s.state.player as unknown as PlayerView).canTalk && !(s.state.player as unknown as PlayerView).towerTalk)) as Moment;
  const me = base.state.player;
  const others = base.state.activePlayers.filter((p) => p.id !== me.playerId);
  base.state.player = { ...me, ...change(me, others) };
  return base;
}

async function open(snapshot: Snapshot) {
  const api = new FakeApi();
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}`, api);
  await settled();
  return { ...view, api };
}

/** Nome acessível que contém o texto (ou começa com ele): os nomes de teste têm parênteses, "Jogador 10 (6)". */
const named = (text: string, prefix = '') => (name: string) => (prefix === '^' ? name.startsWith(text) : name.includes(`${prefix}${text}`));

const lastPost = (api: FakeApi, path: RegExp) => api.calls.filter((c) => c.method === 'POST' && path.test(c.path)).at(-1)?.body;

describe('Baús do Acaso com você entre os empatados', () => {
  it('mostra quem já escolheu e manda o baú livre que você escolher', async () => {
    let owner: Player | undefined;
    const snapshot = moment((_, others) => {
      owner = others[0];
      return { need: 'CHEST', canTalk: false, chestPick: { total: 3, taken: [{ chest: 0, playerId: others[0].id }] } };
    });
    const { api, user } = await open(snapshot);

    const panel = screen.getByRole('heading', { name: 'Baús do Acaso: sua vez' }).closest('section')!;
    // O primeiro baú já tem dono: aparece com o nome dele e não dá para escolher.
    const taken = within(panel).getByRole('button', { name: named(owner!.name, 'de ') });
    expect(taken).toBeDisabled();
    const send = within(panel).getByRole('button', { name: 'Escolha um baú' });
    expect(send).toBeDisabled();

    await user.click(within(panel).getByRole('button', { name: /Baú vinho, livre/ }));
    await user.click(within(panel).getByRole('button', { name: 'Ficar com o baú vinho' }));
    await waitFor(() => expect(lastPost(api, /\/simulate$/)).toMatchObject({ decision: { chest: 1 } }));
  });
});

describe('o Poder do Perdão nas suas mãos', () => {
  it('perdoar ou deixar o banimento seguir', async () => {
    let target: Player | undefined;
    const snapshot = moment((_, others) => {
      target = others[1];
      return { need: 'PARDON', canTalk: false, pardon: { targetId: others[1].id } };
    });
    const { api, user } = await open(snapshot);

    const panel = screen.getByRole('heading', { name: 'O Poder do Perdão' }).closest('section')!;
    expect(within(panel).getByText(target!.name, { selector: 'strong' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Decidir' })).toBeDisabled();
    await user.click(within(panel).getByRole('button', { name: `Perdoar ${target!.name}` }));
    await user.click(within(panel).getByRole('button', { name: 'Decidir' }));
    await waitFor(() => expect(lastPost(api, /\/simulate$/)).toMatchObject({ decision: { pardon: true } }));

    await user.click(within(panel).getByRole('button', { name: 'Deixar o banimento seguir' }));
    await user.click(within(panel).getByRole('button', { name: 'Decidir' }));
    await waitFor(() => expect(lastPost(api, /\/simulate$/)).toMatchObject({ decision: { pardon: false } }));
  });
});

describe('o jantar do veneno e o Círculo de Fogo', () => {
  it('no jantar, mostra quem oferece e manda a resposta; a fase leva o nome do jantar', async () => {
    let giver: Player | undefined;
    const snapshot = moment((_, others) => {
      giver = others[0];
      return {
        need: 'MISSION',
        canTalk: false,
        moment: null,
        mission: {
          prompt: '{user} estende um figo maduro: "Aceita?"',
          playerIds: [others[0].id],
          options: [
            { id: 'accept', label: 'Aceitar' },
            { id: 'refuse', label: 'Recusar com educação' },
          ],
          preview: [{ kind: 'DINNER', tone: null, text: '{user} ofereceu uma pera a {user1}, que aceitou.', playerIds: [others[1].id, others[2].id] }],
        },
      };
    });
    Object.assign(snapshot.state, { special: 'DINNER', phase: 'TRAITORS_MEETING', phaseSimulated: false });
    const { api, user } = await open(snapshot);

    expect(screen.getAllByText('O Jantar').length).toBeGreaterThan(0);
    expect(screen.getByText(/ofereceu uma pera a/)).toBeInTheDocument();
    const panel = screen.getByRole('heading', { name: 'À mesa do jantar' }).closest('section')!;
    expect(within(panel).getByText(giver!.name, { selector: 'strong' })).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Recusar com educação' }));
    await waitFor(() => expect(lastPost(api, /\/simulate$/)).toMatchObject({ decision: { missionAnswer: 'refuse' } }));
  });

  it('no dia do círculo, a mesa redonda vira Círculo de Fogo e não pede voto', async () => {
    const snapshot = moment(() => ({ need: null, canTalk: false, moment: null, invites: [] }));
    Object.assign(snapshot.state, { special: 'FIRE_CIRCLE', phase: 'ROUND_TABLE', phaseSimulated: false });
    await open(snapshot);
    expect(screen.getAllByText('Círculo de Fogo').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Votar/ })).not.toBeInTheDocument();
  });
});

describe('cômodos do castelo', () => {
  it('antes de conversar, escolhe aonde ir (com a dica da porta)', async () => {
    let voice: Player | undefined;
    const snapshot = moment((_, others) => {
      voice = others[0];
      return {
        rooms: {
          open: [
            { id: 'LIBRARY', count: 2, voiceId: others[0].id },
            { id: 'GARDENS', count: 1, voiceId: others[2].id },
          ],
          currentId: null,
          hereIds: [],
          movesLeft: 1,
        },
      };
    });
    const { api, user } = await open(snapshot);

    const panel = screen.getByRole('heading', { name: 'Aonde você vai?' }).closest('section')!;
    // Sem cômodo, ninguém aparece para conversar: só os cômodos.
    expect(screen.queryByRole('heading', { name: 'Conversar' })).not.toBeInTheDocument();
    const library = within(panel).getByRole('button', { name: /Biblioteca/ });
    expect(library).toHaveTextContent(`2 pessoas · dá para ouvir a voz de ${voice!.name}`);
    expect(within(panel).getByRole('button', { name: /Jardins/ })).toHaveTextContent('Exterior');

    await user.click(library);
    await waitFor(() => expect(lastPost(api, /\/room$/)).toEqual({ roomId: 'LIBRARY' }));
  });

  it('no cômodo, só aparece quem está lá; dá para trocar enquanto houver trocas', async () => {
    let here: Player | undefined;
    let away: Player | undefined;
    const snapshot = moment((_, others) => {
      [here, away] = others;
      return {
        rooms: {
          open: [
            { id: 'KITCHEN', count: null, voiceId: null },
            { id: 'SECRET_ROOM', count: null, voiceId: null },
          ],
          currentId: 'KITCHEN',
          hereIds: [others[0].id],
          movesLeft: 1,
        },
      };
    });
    const { user } = await open(snapshot);

    const panel = screen.getByRole('heading', { name: 'Conversar' }).closest('section')!;
    expect(panel).toHaveTextContent('Você está em: Cozinha');
    expect(within(panel).getByRole('button', { name: named(here!.name) })).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: named(away!.name, '^') })).not.toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: 'Trocar de cômodo (1)' }));
    const picker = screen.getByRole('heading', { name: 'Trocar de cômodo' }).closest('section')!;
    // Sem dicas, nada de contagem nem voz.
    expect(within(picker).getByRole('button', { name: /Sala secreta da biblioteca/ })).not.toHaveTextContent('pessoa');
    expect(within(picker).getByRole('button', { name: /Cozinha/ })).toBeDisabled();
    await user.click(within(picker).getByRole('button', { name: 'Ficar onde estou' }));
    expect(screen.getByRole('heading', { name: 'Conversar' })).toBeInTheDocument();
  });
});

describe('momentos do dia com os cômodos', () => {
  it('na tarde no castelo, a trilha mostra os momentos do dia e o botão leva para a mesa redonda (sem simular nada antes)', async () => {
    const steps = ['Café da Manhã', 'Manhã no Castelo', 'Missão', 'Tarde no Castelo', 'Mesa Redonda', 'Noite no Castelo', 'A Noite'].map((label, i) => ({ key: `K${i}`, label }));
    const snapshot = moment(() => ({
      need: null,
      canTalk: false,
      moment: { key: 'K3', label: 'Tarde no Castelo', next: 'Ir para a mesa redonda', continueLabel: null, since: 0, steps, following: 'Mesa Redonda' },
    }));
    snapshot.state.phaseSimulated = false;
    const { api, user } = await open(snapshot);
    const track = screen.getAllByRole('listitem').filter((li) => li.closest('ol')?.querySelector('[aria-current="step"]'));
    expect(track.map((li) => li.textContent)).toEqual(steps.map((step, i) => `${i + 1}${step.label}`));
    expect(screen.getByText('Tarde no Castelo', { selector: '[aria-current="step"] *' })).toBeInTheDocument();
    expect(screen.getByText('Tarde no Castelo: quando quiser, siga em frente')).toBeInTheDocument();
    expect(screen.getByText(/A seguir:/)).toHaveTextContent('A seguir: Mesa Redonda');
    expect(screen.queryByRole('button', { name: 'Avançar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ir para a mesa redonda' }));
    await waitFor(() => expect(api.calls.some((c) => c.method === 'POST' && c.path.endsWith('/moment'))).toBe(true));
    expect(api.calls.some((c) => c.method === 'POST' && c.path.endsWith('/simulate'))).toBe(false);
  });
});

describe('alianças e votos combinados', () => {
  it('chamar para aliança: escolher uma das suas alianças (ou uma nova, só vocês dois)', async () => {
    let friend: Player | undefined;
    let target: Player | undefined;
    const snapshot = moment((me, others) => {
      [friend, target] = others;
      return { alliances: [{ id: 'a7', memberIds: [others[0].id] }], allowedActions: [...new Set([...me.allowedActions, 'ALLIANCE' as const])] };
    });
    const { api, user } = await open(snapshot);
    const panel = screen.getByRole('heading', { name: 'Conversar' }).closest('section')!;
    await user.click(within(panel).getByRole('button', { name: named(target!.name) }));
    await user.click(await screen.findByRole('button', { name: /^Propor aliança/ }));
    expect(await screen.findByText(`Chamar ${target!.name}: para qual aliança?`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: named(`Com ${friend!.name}`) }));
    await waitFor(() => expect(lastPost(api, /\/interactions$/)).toMatchObject({ targetId: target!.id, action: 'ALLIANCE', allianceId: 'a7' }));
  });

  it('convite para votar junto: mostra em quem e responde com o tipo do convite', async () => {
    let inviter: Player | undefined;
    let target: Player | undefined;
    const snapshot = moment((_, others) => {
      [inviter, target] = others;
      return { need: null, invites: [{ kind: 'VOTE', fromId: others[0].id, groupId: null, memberIds: [others[0].id], targetId: others[1].id }] };
    });
    const { api, user } = await open(snapshot);
    const panel = screen.getByRole('heading', { name: 'Convite para votar junto' }).closest('section')!;
    expect(panel).toHaveTextContent(`${inviter!.name} quer que vocês votem juntos em ${target!.name} na mesa de hoje.`);
    await user.click(within(panel).getByRole('button', { name: 'Votar junto' }));
    await waitFor(() => expect(lastPost(api, /\/invites$/)).toMatchObject({ inviterId: inviter!.id, kind: 'VOTE', accept: true }));
  });
});
