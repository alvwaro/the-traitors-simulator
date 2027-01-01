import { screen, within } from '@testing-library/react';
import { domToPng } from 'modern-screenshot';
import { describe, expect, it, vi } from 'vitest';
import type { DayHistory, GameState, Player, RoundTableRecord, SeasonHistory } from '../../domain/models';
import { FakeApi, findSnapshot, fixtures, type Snapshot } from '../../test/fakeApi';
import { renderApp, settled } from '../../test/render';
import { leaving, passAct, scene } from '../../test/stage';
import { whenFinalStarts } from './components/EndgameCall';

type Moment = Snapshot & { state: { activePlayers: Player[]; day: number }; history: SeasonHistory };
type Choice = { voterId: string; choice: 'END_GAME' | 'BANISH_AGAIN' };
type Body = { endgameVotes: Choice[]; banishedPlayerId: string | null; votes: { voterId: string; targetId: string; round: number }[]; revealRole?: boolean };

const manual = (label: string) => structuredClone(findSnapshot(fixtures.games.manual, (s) => s.label === label)) as Moment;

/** API falsa da Mesa Final: guarda cada rodada na história e tira o banido da mesa (sem revelar, se pedido). */
class FinalTableApi extends FakeApi {
  override post<T>(path: string, body?: unknown): Promise<T> {
    if (!path.endsWith('endgame-round-table')) return super.post<T>(path, body);
    this.calls.push({ method: 'POST', path, body });
    return Promise.resolve(structuredClone(this.record(body as Body)) as T);
  }

  private record(sent: Body): RoundTableRecord {
    const moment = this.snapshot as Moment;
    const history = structuredClone((this.history ?? moment.history) as SeasonHistory);
    const day = history.days.find((d) => d.day.number === moment.state.day)!;
    const out = sent.banishedPlayerId;
    const secret = sent.revealRole === false;
    const record: RoundTableRecord = {
      id: `final-${day.roundTables.length}`,
      dayId: day.day.id,
      kind: 'ENDGAME',
      sequence: day.roundTables.length + 1,
      banishedPlayerId: out,
      votes: sent.votes.map((v, i) => ({ id: `v${i}`, ...v })),
      endgameVotes: sent.endgameVotes.map((v, i) => ({ id: `e${i}`, ...v })),
      chests: [],
      notes: null,
      revealedRole: out && !secret ? 'FAITHFUL' : null,
      createdAt: '2026-11-06T00:00:00Z',
    };
    day.roundTables = [...day.roundTables, record];
    history.players = history.players.map((p) => (p.id === out ? { ...p, status: 'BANISHED', ...(secret && { roleHidden: true }) } : p));
    this.history = history;
    this.snapshot = { ...moment, state: { ...moment.state, activePlayers: moment.state.activePlayers.filter((p) => p.id !== out) } };
    return record;
  }
}

async function open(snapshot: Snapshot, api: FakeApi = new FakeApi()) {
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}`, api);
  await settled();
  return view;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const lastCall = (api: FakeApi, path: RegExp) => api.calls.filter((c) => c.method === 'POST' && path.test(c.path)).at(-1);
/** O texto da última arte transformada em imagem (o cartão montado fora da tela). */
const lastArt = () => (vi.mocked(domToPng).mock.calls.at(-1)?.[0] as HTMLElement | undefined)?.textContent ?? '';
/** A linha de um jogador no formulário da Mesa Final. */
const row = (p: Player) => screen.getByText(p.name, { selector: 'p' }).closest('li')!;

describe('iniciar a final (temporada manual)', () => {
  it('com o top 6, o convite aparece fora das informações e começa a final', async () => {
    const snapshot = manual('3:ROUND_TABLE:antes');
    expect(snapshot.state.activePlayers).toHaveLength(6);
    const { user, api } = await open(snapshot);

    const call = screen.getByRole('region', { name: 'Final' });
    expect(within(call).getByText('Top 6: a final já pode começar')).toBeInTheDocument();
    expect(within(call).getByText('A mesa redonda de hoje vira a Mesa Final agora.')).toBeInTheDocument();

    // As ferramentas (dentro de "Exibir informações") não repetem o botão.
    await user.click(button('Exibir informações'));
    expect(screen.getAllByRole('button', { name: 'Iniciar a final' })).toHaveLength(1);

    await user.click(within(call).getByRole('button', { name: 'Iniciar a final' }));
    const confirm = await screen.findByRole('dialog', { name: 'Iniciar a final?' });
    await user.click(within(confirm).getByRole('button', { name: 'Iniciar' }));
    expect(lastCall(api, /\/endgame$/)?.path).toBe(`/seasons/${snapshot.details.id}/endgame`);
  });

  it.each([
    ['2:ROUND_TABLE:antes', 'Ir para a mesa redonda'],
    ['3:ENDGAME_ROUND_TABLE:antes', 'Avançar'],
  ])('sem o top 6 (ou já na final), não há convite · %s', async (label, next) => {
    await open(manual(label));
    expect(screen.getByRole('button', { name: next })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Final' })).not.toBeInTheDocument();
  });
});

describe('Mesa Final no modo manual', () => {
  it('as artes mostram a rodada atual, e quem sai pode levar o papel em segredo', async () => {
    const snapshot = manual('3:ENDGAME_ROUND_TABLE:antes');
    const players = snapshot.state.activePlayers;
    const [first, second, , , , last] = players;
    const api = new FinalTableApi();
    const { user } = await open(snapshot, api);
    /** Gera a arte do botão e fecha a prévia (o texto fica em lastArt). */
    async function art(name: string) {
      await user.click(button(name));
      await screen.findByRole('dialog', { name: 'Arte para o story' });
      await user.keyboard('{Escape}');
    }
    const noVotes = () => expect(screen.queryByRole('button', { name: 'Estilizar votos' })).not.toBeInTheDocument();
    noVotes();

    // Rodada 1: a arte não mostra quem escolheu encerrar ou banir de novo; os votos, só quando houver.
    await user.click(within(row(first)).getByRole('button', { name: 'Banir de novo' }));
    noVotes();
    for (const p of players.slice(1)) await user.click(within(row(p)).getByRole('button', { name: 'Encerrar' }));
    await art('Estilizar para o Instagram');
    expect(lastArt()).not.toMatch(/Banir de novo|Encerrar/);

    for (const p of players) await user.selectOptions(screen.getByLabelText(`Voto de ${p.name}`), (p === last ? first : last).id);
    await art('Estilizar votos');
    expect(lastArt()).toContain('5 votos');
    expect(lastArt()).not.toMatch(/Banir de novo|Encerrar/);
    expect(button('Revelar o papel')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('Não revelar'));
    await user.click(button('Registrar rodada'));

    const body = lastCall(api, /endgame-round-table$/)!.body as Body;
    expect(body).toMatchObject({ banishedPlayerId: last.id, revealRole: false });
    // A rodada é contada como nas simuladas: as escolhas no fogo, os votos e a saída, que não entrega o papel.
    const summary = () => screen.queryByText(/não revelado à mesa/);
    expect(await screen.findByRole('region', { name: 'O Fogo da Verdade' })).toBeInTheDocument();
    await passAct(user);
    expect(scene('A votação')).toBeInTheDocument();
    await passAct(user);
    await user.click(button('Pular'));
    expect(within(leaving()!).getByText('Papel em segredo')).toBeInTheDocument();
    expect(summary()).not.toBeInTheDocument();
    await user.click(button('Continuar'));
    expect(summary()).toBeInTheDocument();
    await art('Estilizar para o Instagram');
    expect(lastArt()).toContain('foi banido(a) na Mesa Final');
    expect(lastArt()).toContain('e saiu sem revelar o papel');
    // Até a rodada 2 começar, os votos são os da rodada 1 (a que acabou de acontecer).
    await art('Estilizar votos');
    expect(lastArt()).toContain(last.name);
    expect(lastArt()).toContain('5 votos');

    // A rodada 2 começou: nada da rodada passada (nem os votos, nem quem saiu nela).
    await user.click(within(row(second)).getByRole('button', { name: 'Banir de novo' }));
    noVotes();
    await art('Estilizar para o Instagram');
    expect(lastArt()).toContain(second.name);
    expect(lastArt()).not.toContain(last.name);
    expect(lastArt()).not.toMatch(/votos?\b|Banir de novo/);

    // A rodada 1 não revelou: a 2 já começa sem revelar.
    for (const p of players.slice(0, 5).filter((p) => p !== second)) await user.click(within(row(p)).getByRole('button', { name: 'Encerrar' }));
    expect(button('Não revelar')).toHaveAttribute('aria-pressed', 'true');

    // Um voto marcado entra na arte; voltou atrás (unânime), ele deixa de valer e some.
    await user.selectOptions(screen.getByLabelText(`Voto de ${first.name}`), second.id);
    await art('Estilizar votos');
    expect(lastArt()).toContain('1 voto');
    await user.click(within(row(second)).getByRole('button', { name: 'Encerrar' }));
    noVotes();
    await user.click(button('Encerrar o jogo'));
    expect((lastCall(api, /endgame-round-table$/)!.body as Body).revealRole).toBeUndefined();
    expect(await screen.findByRole('region', { name: 'O Fogo da Verdade' })).toBeInTheDocument();
    await passAct(user);
    expect(screen.getByText('Todos votaram para encerrar. Avance para a final.')).toBeInTheDocument();

    // Rodada unânime: quem ficou à mesa, sem o banido da rodada 1 e sem votos.
    noVotes();
    await art('Estilizar para o Instagram');
    expect(lastArt()).toContain(first.name);
    expect(lastArt()).not.toContain(last.name);
    expect(lastArt()).not.toMatch(/foi banido|votos?\b|Encerrar|Banir de novo/);
  });
});

describe('quando a Mesa Final acontece', () => {
  const at = (day: number, phase: string, regularTableToday = false) =>
    whenFinalStarts({
      state: { day, phase } as GameState,
      today: { roundTables: regularTableToday ? [{ kind: 'REGULAR' }] : [] } as unknown as DayHistory,
    });

  it('a mesa redonda de hoje vira a Mesa Final enquanto ainda não aconteceu', () => {
    expect(at(4, 'BREAKFAST')).toBe('A mesa redonda de hoje vira a Mesa Final.');
    expect(at(4, 'MISSION')).toBe('A mesa redonda de hoje vira a Mesa Final.');
    expect(at(4, 'ROUND_TABLE')).toBe('A mesa redonda de hoje vira a Mesa Final agora.');
  });

  it('depois da mesa (ou no 1º dia, que não tem mesa), a noite acontece antes', () => {
    const night = 'A noite ainda acontece; a Mesa Final é no próximo dia.';
    expect(at(4, 'ROUND_TABLE', true)).toBe(night);
    expect(at(4, 'TRAITORS_MEETING')).toBe(night);
    expect(at(1, 'MISSION')).toBe(night);
  });
});
