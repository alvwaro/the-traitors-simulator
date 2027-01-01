import { render, screen, waitFor, within } from '@testing-library/react';
import { domToPng } from 'modern-screenshot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chestLabel, emptyChestOwner } from '../../../domain/chests';
import type { DayHistory, Player, RoundTableRecord, SeasonHistory } from '../../../domain/models';
import { drawVotes, keepRevoteRule } from '../../../domain/votes';
import { DayChronicle } from '../../history/components/DayChronicle';
import { FakeApi, findSnapshot, fixtures, type Snapshot } from '../../../test/fakeApi';
import { renderApp, settled } from '../../../test/render';
import { counting, leaving, passAct, passActs, reduceMotion, scene } from '../../../test/stage';
import { loneLayout, pairLayout, waitingLayout } from '../story/ChestsScene';
import { nameLines } from '../story/storyParts';
import { StoryCard } from '../story/StoryCard';
import { chestsDraftScene, openedChestsScene, type StoryScene } from '../story/storyScene';

type Moment = Snapshot & { state: { activePlayers: Player[]; day: number }; history: SeasonHistory };
type Body = { banishedPlayerId: string; votes: { voterId: string; targetId: string; round: number }[]; chests: { chest: number; playerId: string; empty: boolean }[] };

const manual = (label: string) => structuredClone(findSnapshot(fixtures.games.manual, (s) => s.label === label)) as Moment;
const automatic = (label: string) => structuredClone(findSnapshot(fixtures.games.automatic, (s) => s.label === label)) as Moment;
const today = (s: Moment) => s.history.days.find((d) => d.day.number === s.state.day)!;

/** API falsa que guarda a mesa registrada na história (a tela recarrega e mostra o resultado). */
class RecordingApi extends FakeApi {
  override async post<T>(path: string, body?: unknown): Promise<T> {
    if (/phase\/(endgame-)?round-table$/.test(path)) {
      const sent = body as Body;
      const history = structuredClone((this.history ?? this.snapshot.history) as SeasonHistory);
      const day = history.days.find((d) => d.day.number === this.snapshot.state.day)!;
      const record: RoundTableRecord = {
        id: `rt-${day.roundTables.length}`,
        dayId: day.day.id,
        kind: path.endsWith('endgame-round-table') ? 'ENDGAME' : 'REGULAR',
        sequence: day.roundTables.length + 1,
        banishedPlayerId: sent.banishedPlayerId,
        votes: sent.votes.map((v, i) => ({ id: `v${i}`, ...v })),
        endgameVotes: [],
        chests: (sent.chests ?? []).map((c, i) => ({ id: `c${i}`, ...c })),
        notes: null,
        revealedRole: 'FAITHFUL',
        createdAt: '2026-11-05T00:00:00Z',
      };
      day.roundTables = [...day.roundTables, record];
      history.players = history.players.map((p) => (p.id === sent.banishedPlayerId ? { ...p, status: 'BANISHED' } : p));
      this.history = history;
      await super.post<T>(path, body);
      return structuredClone(record) as T;
    }
    return super.post<T>(path, body);
  }
}

async function open(snapshot: Snapshot, api: FakeApi = new FakeApi()) {
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}`, api);
  await settled();
  return view;
}

const voteSelect = (p: Player) => screen.queryByLabelText(`Voto de ${p.name}`) as HTMLSelectElement | null;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const lastCall = (api: FakeApi, path: RegExp) => api.calls.filter((c) => c.method === 'POST' && path.test(c.path)).at(-1);
/** O texto da última arte transformada em imagem (o cartão montado fora da tela). */
const lastArt = () => (vi.mocked(domToPng).mock.calls.at(-1)?.[0] as HTMLElement | undefined)?.textContent ?? '';

// Menos movimento: os baús abrem na hora (sem esperar a animação).
beforeEach(reduceMotion);
afterEach(() => vi.unstubAllGlobals());

describe('revotação no quadro de votos', () => {
  it('o sorteio da revotação deixa os empatados de fora e só vota neles', () => {
    const first = [
      { voterId: 'a', targetId: 'b', round: 1 },
      { voterId: 'b', targetId: 'a', round: 1 },
    ];
    const revote = drawVotes(['a', 'b', 'c', 'd'], first, 2, () => 0.99);
    expect(revote.map((v) => v.voterId)).toEqual(['c', 'd']);
    expect(revote.every((v) => v.targetId === 'a' || v.targetId === 'b')).toBe(true);
    expect(drawVotes(['a', 'b', 'c'], [], 1, () => 0).map((v) => [v.voterId, v.targetId])).toEqual([['a', 'b'], ['b', 'a'], ['c', 'a']]);
  });

  it('mudou a votação: a revotação perde o que deixou de valer', () => {
    const votes = [
      { voterId: 'a', targetId: 'b', round: 1 },
      { voterId: 'b', targetId: 'a', round: 1 },
      { voterId: 'c', targetId: 'a', round: 2 },
      { voterId: 'a', targetId: 'b', round: 2 },
    ];
    expect(keepRevoteRule(votes)).toEqual([votes[0], votes[1], votes[2]]);
    // sem o empate da primeira rodada, a revotação some
    expect(keepRevoteRule([{ voterId: 'c', targetId: 'b', round: 1 }, ...votes.slice(0, 1), votes[2]])).toEqual([
      { voterId: 'c', targetId: 'b', round: 1 },
      votes[0],
    ]);
  });
});

describe('arte dos Baús do Acaso', () => {
  const players = (manual('2:ROUND_TABLE:antes').state.activePlayers as Player[]).map((p, i) => ({
    ...p,
    imageUrl: i % 2 ? `https://example.com/${i}.png` : null,
  }));
  const byId = new Map(players.map((p) => [p.id, p]));
  const draw = (scene: StoryScene) => render(<StoryCard scene={scene} seasonName="Temporada" currency="BRL" />);
  const states = (container: HTMLElement) => [...container.querySelectorAll('[data-chest-state]')].map((el) => el.getAttribute('data-chest-state'));

  it('ninguém escolheu ainda: os baús lado a lado no centro e os empatados embaixo, esperando', () => {
    const { container } = draw(chestsDraftScene(players.slice(0, 3), ['', '', '']));
    expect(screen.getByText('OS BAÚS DO ACASO')).toBeInTheDocument();
    expect(screen.queryByText('O destino decide')).not.toBeInTheDocument();
    // o fundo é o das outras artes, no vermelho-escuro da torre
    expect(container.firstElementChild).toHaveClass('card', 'plain', 'theme-tower');
    // baús lisos: só cores e contornos, sem degradê nem sombra
    expect(container.querySelectorAll('linearGradient, radialGradient, filter, ellipse')).toHaveLength(0);
    expect(states(container)).toEqual(['closed', 'closed', 'closed']);
    // um quadro com os baús (sem o nome das cores) e outro com os empatados
    expect(container.querySelectorAll('.box')).toHaveLength(2);
    expect(screen.queryByText(/cinza-azulado|vinho|dourado/)).not.toBeInTheDocument();
    expect(screen.getByText('Empatados')).toBeInTheDocument();
    for (const p of players.slice(0, 3)) expect(screen.getByText(p.name)).toBeInTheDocument();
    // sem foto, as iniciais; e nenhuma pista do conteúdo
    expect(screen.getByText('J1')).toBeInTheDocument();
    expect(screen.queryByText(/Escudo|vazio/)).not.toBeInTheDocument();
  });

  it('com escolhas: o baú com a foto ao lado; os livres com "?" e quem falta continua embaixo', () => {
    const [a, b, c] = players;
    const { container } = draw(chestsDraftScene([a, b, c], [b.id, '', '']));
    expect(states(container)).toEqual(['closed', 'closed', 'closed']);
    expect(screen.getByText('Baú vinho')).toBeInTheDocument();
    expect(screen.getByText('Baú dourado')).toBeInTheDocument();
    const waiting = screen.getByText('Empatados').parentElement!;
    expect(within(waiting).getByText(a.name)).toBeInTheDocument();
    expect(within(waiting).getByText(c.name)).toBeInTheDocument();
    expect(within(waiting).queryByText(b.name)).not.toBeInTheDocument();
    expect(screen.getByText(b.name)).toBeInTheDocument();
  });

  it('todos associados: cada baú com a foto ao lado, sem ninguém esperando', () => {
    const [a, b] = players;
    const { container } = draw(chestsDraftScene([a, b], [b.id, a.id]));
    expect(states(container)).toEqual(['closed', 'closed']);
    expect(screen.queryByText('Empatados')).not.toBeInTheDocument();
    expect(screen.getByText(a.name)).toBeInTheDocument();
    expect(screen.queryByText(/Escudo|vazio/)).not.toBeInTheDocument();
    expect(container.querySelector('.doomed')).toBeNull();
  });

  it('abertos: os escudos, o baú vazio e o banido em destaque', () => {
    const chests = players.slice(0, 3).map((p, chest) => ({ chest, playerId: p.id, empty: chest === 2 }));
    const { container } = draw(openedChestsScene(chests, byId));
    expect(states(container)).toEqual(['shield', 'shield', 'empty']);
    expect(screen.getAllByText('Escudo')).toHaveLength(2);
    expect(screen.getByText('Baú vazio · banido(a)')).toBeInTheDocument();
    expect(screen.getByText('abriu o baú vazio e foi banido(a)')).toBeInTheDocument();
    expect(container.querySelectorAll('.doomed')).toHaveLength(1);
  });

  it.each([2, 3, 4, 6, 7, 13])('desenha com %i empatados: sem escolha, pela metade, completo e aberto', (count) => {
    const many = Array.from({ length: count }, (_, i) => ({ ...players[i % players.length], id: `p${i}`, name: `${players[i % players.length].name} número ${i}` }));
    const map = new Map(many.map((p) => [p.id, p]));
    const half = many.map((p, i) => (i % 2 ? '' : p.id));
    const scenes: StoryScene[] = [
      chestsDraftScene(many, many.map(() => '')),
      chestsDraftScene(many, half),
      chestsDraftScene(many, many.map((p) => p.id)),
      openedChestsScene(many.map((p, chest) => ({ chest, playerId: p.id, empty: chest === 0 })), map),
    ];
    for (const scene of scenes) {
      const { container, unmount } = draw(scene);
      expect(container.querySelectorAll('[data-chest-state]')).toHaveLength(count);
      unmount();
    }
  });

  it('a composição se ajusta à quantidade: sempre dentro da área, sem cortar ninguém', () => {
    // dentro de um quadro da largura da arte sobram 480 - 2 × (18 + 1) = 442
    const inner = 442;
    for (let count = 1; count <= 30; count++) {
      for (const cellHeight of [180, 208, 232]) {
        for (const height of [300, 450, 578]) {
          const { columns, scale } = pairLayout(count, cellHeight, height);
          const rows = Math.ceil(count / columns);
          expect(columns * 230 * scale + (columns - 1) * 14).toBeLessThanOrEqual(480.01);
          expect(rows * cellHeight * scale + (rows - 1) * 16).toBeLessThanOrEqual(height + 0.01);
        }
      }
      const waiting = waitingLayout(count, true);
      expect(waiting.perRow * 112 * waiting.scale + (waiting.perRow - 1) * 12).toBeLessThanOrEqual(inner + 0.01);
      const lone = loneLayout(count, 450);
      expect(lone.perRow * 124 * lone.scale + (lone.perRow - 1) * 18).toBeLessThanOrEqual(inner + 0.01);
      expect(lone.rows * 112 * lone.scale + (lone.rows - 1) * 16 + 42).toBeLessThanOrEqual(450.01);
    }
    // pares: até dois numa coluna, de três a seis em duas, depois três (a mesma arrumação antes e depois de abrir)
    expect(pairLayout(2, 180, 578).columns).toBe(1);
    expect(pairLayout(3, 180, 578).columns).toBe(2);
    expect(pairLayout(6, 208, 500).columns).toBe(2);
    expect(pairLayout(7, 180, 578).columns).toBe(3);
    // sem escolha, os baús ficam lado a lado (uma linha até seis)
    expect(loneLayout(3, 450)).toMatchObject({ perRow: 3, rows: 1 });
    expect(loneLayout(6, 450)).toMatchObject({ perRow: 6, rows: 1 });
    expect(loneLayout(7, 450)).toMatchObject({ perRow: 4, rows: 2 });
  });

  it('nome longo vai em duas linhas, quebrando no espaço do meio', () => {
    expect(nameLines('Ana')).toEqual(['Ana']);
    expect(nameLines('Maria Eduarda dos Santos')).toEqual(['Maria Eduarda', 'dos Santos']);
    expect(nameLines('Supercalifragilístico')).toEqual(['Supercalifragilístico']);
  });
});

describe('Baús do Acaso no modo manual', () => {
  it('mesa redonda: empate, último apelo, revotação, os baús, a arte e a revelação', async () => {
    const snapshot = manual('2:ROUND_TABLE:antes');
    const [p0, p1, p2, p3, p4] = snapshot.state.activePlayers;
    const api = new RecordingApi();
    const { user } = await open(snapshot, api);

    // Antes, a tarde no castelo: só as conversas.
    expect(voteSelect(p0)).toBeFalsy();
    await user.click(button('Ir para a mesa redonda'));

    // Votação: p0 e p1 empatam com dois votos.
    await user.selectOptions(voteSelect(p0)!, p1.id);
    await user.selectOptions(voteSelect(p1)!, p0.id);
    await user.selectOptions(voteSelect(p2)!, p0.id);
    await user.selectOptions(voteSelect(p3)!, p1.id);
    expect(screen.getByText(/Cada um faz um último apelo; depois, abra a revotação/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Baús do Acaso' })).not.toBeInTheDocument();

    // Revotação: quem empatou não vota e só os empatados recebem votos.
    await user.click(button('Abrir revotação'));
    expect(screen.getByRole('tab', { name: 'Revotação 1' })).toHaveAttribute('aria-selected', 'true');
    expect(voteSelect(p0)).toBeNull();
    expect(voteSelect(p1)).toBeNull();
    expect([...voteSelect(p4)!.options].map((o) => o.value)).toEqual(['', p0.id, p1.id]);
    await user.selectOptions(voteSelect(p2)!, p0.id);
    await user.selectOptions(voteSelect(p3)!, p1.id);
    expect(screen.getByText(/O empate persistiu entre .* Os Baús do Acaso podem decidir/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Estilizar baús' })).not.toBeInTheDocument();

    // Desempate pelos baús: só os empatados, um baú por jogador, na ordem das cores.
    await user.click(button('Baús do Acaso'));
    expect(screen.queryByRole('button', { name: /^(Banir |Escolha quem será)/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gerar imagem' })).not.toBeInTheDocument();
    const mist = screen.getByLabelText('Baú cinza-azulado') as HTMLSelectElement;
    const wine = screen.getByLabelText('Baú vinho') as HTMLSelectElement;
    expect(screen.queryByLabelText('Baú dourado')).not.toBeInTheDocument();
    expect([...mist.options].map((o) => o.value)).toEqual(['', p0.id, p1.id]);
    expect(button('Abrir baús')).toBeDisabled();

    // A arte fica com os outros botões de estilizar e acompanha a escolha: antes dela, os empatados esperam embaixo.
    await user.click(button('Estilizar baús'));
    const preview = await screen.findByRole('dialog', { name: 'Arte para o story' });
    expect(within(preview).getByRole('img', { name: /Baús · Dia II · Mesa Redonda/ })).toBeInTheDocument();
    expect(within(preview).getByRole('link', { name: 'Baixar imagem' }).getAttribute('download')).toMatch(/baus-dia-ii-mesa-redonda\.png$/);
    expect(lastArt()).toContain('Empatados');
    expect(lastArt()).not.toMatch(/Escudo|vazio/);
    await user.keyboard('{Escape}');

    await user.selectOptions(mist, p1.id);
    expect(within(wine).getByRole('option', { name: p1.name })).toBeDisabled();
    expect(button('Abrir baús')).toBeDisabled();
    await user.selectOptions(wine, p0.id);
    await user.click(button('Estilizar baús'));
    await screen.findByRole('dialog', { name: 'Arte para o story' });
    expect(lastArt()).not.toContain('Empatados');
    expect(lastArt()).toContain(p0.name);
    await user.keyboard('{Escape}');

    // Abrir: o sorteio acontece agora; quem tirar o vazio é banido(a) na hora.
    await user.click(button('Abrir baús'));
    const body = lastCall(api, /phase\/round-table$/)!.body as Body;
    expect(body.chests.map((c) => [c.chest, c.playerId])).toEqual([[0, p1.id], [1, p0.id]]);
    expect(body.chests.filter((c) => c.empty)).toHaveLength(1);
    expect(body.banishedPlayerId).toBe(emptyChestOwner(body.chests));
    expect(body.votes.filter((v) => v.round === 2).map((v) => v.voterId)).toEqual([p2.id, p3.id]);

    // A mesa registrada é contada do começo: a votação, a revotação, os baús e, só então, a saída.
    const banished = [p0, p1].find((p) => p.id === body.banishedPlayerId)!;
    const chests = () => screen.queryByText('Os Baús do Acaso foram abertos');
    expect(await screen.findByRole('region', { name: 'A votação' })).toBeInTheDocument();
    await passAct(user);
    expect(scene(/^Revotação entre/)).toBeInTheDocument();
    expect(chests()).not.toBeInTheDocument();
    await passAct(user);
    await waitFor(() => expect(leaving()).toBeInTheDocument());
    expect(within(leaving()!).getByText(`${banished.name} foi banido(a)`)).toBeInTheDocument();
    await passAct(user);
    expect(chests()).toBeInTheDocument();
    expect(screen.getByText(`${chestLabel(body.chests.find((c) => c.empty)!.chest)} · Vazio · banido(a)`)).toBeInTheDocument();
    expect(screen.getByText('O empate persistiu e o baú vazio decidiu.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gerar imagem' })).not.toBeInTheDocument();

    // Depois da abertura, a mesma arte mostra os baús abertos.
    await user.click(button('Estilizar baús'));
    await screen.findByRole('dialog', { name: 'Arte para o story' });
    expect(lastArt()).toContain('abriu o baú vazio e foi banido(a)');
    expect(lastArt()).toContain('Escudo');
  });

  it('mesa final: todos empatados, ninguém vota de novo e os seis baús decidem', async () => {
    const snapshot = manual('3:ENDGAME_ROUND_TABLE:antes');
    const players = snapshot.state.activePlayers;
    expect(players).toHaveLength(6);
    const api = new RecordingApi();
    const { user } = await open(snapshot, api);

    for (const b of screen.getAllByRole('button', { name: 'Banir de novo' })) await user.click(b);
    // cada um vota no próximo: todos empatam com um voto
    for (const [i, p] of players.entries()) await user.selectOptions(voteSelect(p)!, players[(i + 1) % players.length].id);
    expect(screen.getByText(/Todos à mesa empataram/)).toBeInTheDocument();
    expect(button('Abrir revotação')).toBeDisabled();

    await user.click(button('Baús do Acaso'));
    const colors = ['cinza-azulado', 'vinho', 'dourado', 'esmeralda', 'ametista', 'grafite'];
    for (const [i, color] of colors.entries()) await user.selectOptions(screen.getByLabelText(`Baú ${color}`), players[i].id);
    expect(screen.queryByRole('button', { name: 'Registrar rodada' })).not.toBeInTheDocument();
    await user.click(button('Abrir baús'));

    const body = lastCall(api, /endgame-round-table$/)!.body as Body & { endgameVotes: { choice: string }[] };
    expect(body.endgameVotes.every((v) => v.choice === 'BANISH_AGAIN')).toBe(true);
    expect(body.chests.map((c) => c.playerId)).toEqual(players.map((p) => p.id));
    expect(body.chests.filter((c) => c.empty)).toHaveLength(1);
    expect(body.banishedPlayerId).toBe(emptyChestOwner(body.chests));
    // As escolhas no fogo, os votos, os baús e a saída; depois, o resumo da rodada.
    await waitFor(() => expect(counting()).toBeInTheDocument());
    await passActs(user);
    await waitFor(() => expect(leaving()).toBeInTheDocument());
    await passAct(user);
    expect(screen.getByText('Os Baús do Acaso foram abertos')).toBeInTheDocument();
  });

  it('modo automático: os baús aparecem abertos, sem botão de arte', async () => {
    const snapshot = automatic('2:ROUND_TABLE:depois');
    const table = today(snapshot).roundTables.find((t) => t.kind === 'REGULAR')!;
    const other = snapshot.history.players.find((p) => p.id !== table.banishedPlayerId && p.status === 'ACTIVE')!;
    table.chests = [
      { id: 'c0', chest: 0, playerId: other.id, empty: false },
      { id: 'c1', chest: 1, playerId: table.banishedPlayerId!, empty: true },
    ];
    const { user } = await open(snapshot);
    expect(screen.queryByText('Os Baús do Acaso foram abertos')).not.toBeInTheDocument();
    await passActs(user);
    expect(screen.getByText('Os Baús do Acaso foram abertos')).toBeInTheDocument();
    expect(screen.getByText('Baú cinza-azulado · Escudo')).toBeInTheDocument();
    expect(screen.getByText('Baú vinho · Vazio · banido(a)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Estilizar baús|Gerar imagem/ })).not.toBeInTheDocument();
  });
});

describe('crônica do dia', () => {
  it('conta quem ficou com cada baú', () => {
    const snapshot = manual('2:ROUND_TABLE:depois');
    const day = structuredClone(today(snapshot)) as DayHistory;
    const [table] = day.roundTables;
    const playersById = new Map(snapshot.history.players.map((p) => [p.id, p]));
    const other = snapshot.history.players.find((p) => p.id !== table.banishedPlayerId)!;
    table.chests = [
      { id: 'c1', chest: 1, playerId: table.banishedPlayerId!, empty: true },
      { id: 'c0', chest: 0, playerId: other.id, empty: false },
    ];
    render(<DayChronicle day={day} playersById={playersById} currency="BRL" />);
    const banished = playersById.get(table.banishedPlayerId!)!;
    expect(screen.getByText(`O empate persistiu e os Baús do Acaso decidiram: ${other.name}, baú cinza-azulado (escudo) · ${banished.name}, baú vinho (vazio).`)).toBeInTheDocument();
  });
});
