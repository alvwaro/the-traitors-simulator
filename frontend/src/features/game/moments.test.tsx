import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { manualMoment } from '../../domain/moments';
import type { DayHistory, GameState, Player, SimulationEventRecord } from '../../domain/models';
import { FakeApi, findSnapshot, fixtures, type Snapshot } from '../../test/fakeApi';
import { renderApp, settled } from '../../test/render';
import { DayChronicle } from '../history/components/DayChronicle';
import { EndgameFeed } from './auto/EndgameFeed';

const at = (list: Snapshot[], label: string) => structuredClone(findSnapshot(list, (s) => s.label === label));
const event = (over: Partial<SimulationEventRecord>): SimulationEventRecord =>
  ({ id: String(Math.random()), dayId: 'd', phase: 'ENDGAME_ROUND_TABLE', sequence: 1, kind: 'NARRATION', tone: null, text: '', playerIds: [], isPrivate: false, ...over }) as SimulationEventRecord;
const people = ['Ana', 'Bia', 'Caio'].map((name, i) => ({ id: `p${i}`, name, imageUrl: null, status: 'ACTIVE' }) as unknown as Player);
const byId = new Map(people.map((p) => [p.id, p]));

async function open(snapshot: Snapshot) {
  const api = new FakeApi();
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}`, api);
  await settled();
  return { ...view, api };
}

beforeEach(() => sessionStorage.clear());

describe('os momentos do dia em todos os modos', () => {
  it('manual: a trilha mostra os mesmos momentos, e o segundo só começa quando o usuário segue', async () => {
    const { user, api } = await open(at(fixtures.games.manual, '2:ROUND_TABLE:antes'));
    const steps = screen.getAllByRole('listitem').map((li) => li.textContent);
    for (const label of ['Manhã no Castelo', 'Tarde no Castelo', 'Mesa Redonda', 'Noite no Castelo']) expect(steps.some((s) => s?.includes(label))).toBe(true);
    expect(screen.getByRole('heading', { name: 'Tarde no Castelo' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ir para a mesa redonda' }));
    expect(screen.getByRole('heading', { name: 'Mesa Redonda' })).toBeInTheDocument();
    // Só a tela muda: a API não sabe dos momentos da manual.
    expect(api.calls.some((c) => c.path.endsWith('/moment'))).toBe(false);
  });

  it('manual: o primeiro dia continua com missão, e a fase já registrada abre na segunda parte', () => {
    const state = (day: number, phase: string) => ({ day, phase, season: { mode: 'MANUAL', status: 'IN_PROGRESS' } }) as unknown as GameState;
    expect(manualMoment(state(1, 'MISSION'), false)).toMatchObject({ key: 'MISSION', next: null });
    expect(manualMoment(state(2, 'MISSION'), false)).toMatchObject({ key: 'MORNING', next: 'Ir para a missão', following: 'Missão' });
    expect(manualMoment(state(2, 'MISSION'), true)).toMatchObject({ key: 'MISSION', next: null, following: 'Tarde no Castelo' });
  });

  it('automática: o momento vem da API, com o botão de seguir', async () => {
    const snapshot = structuredClone(findSnapshot(fixtures.games.automatic, (s) => s.state.phase === 'ROUND_TABLE'));
    Object.assign(snapshot.state, {
      phaseSimulated: true,
      moment: { key: 'AFTERNOON', label: 'Tarde no Castelo', next: 'Ir para a mesa redonda', continueLabel: null, since: 0, following: 'Mesa Redonda', steps: [{ key: 'AFTERNOON', label: 'Tarde no Castelo' }, { key: 'TABLE', label: 'Mesa Redonda' }] },
    });
    const { user, api } = await open(snapshot);
    expect(screen.getByRole('heading', { name: 'Tarde no Castelo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Avançar' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ir para a mesa redonda' }));
    expect(api.calls.some((c) => c.method === 'POST' && c.path.endsWith('/moment'))).toBe(true);
  });

  it('a crônica separa a narrativa por momento', () => {
    const events = [
      event({ phase: 'ROUND_TABLE', text: 'conversa da tarde' }),
      event({ phase: 'ROUND_TABLE', kind: 'MOMENT', text: 'Mesa Redonda' }),
      event({ phase: 'ROUND_TABLE', text: 'hora de votar' }),
    ];
    const day = { day: { id: 'd', number: 2 }, phases: [], missions: [], roundTables: [], traitorsMeeting: null, events } as unknown as DayHistory;
    render(<DayChronicle day={day} playersById={byId} currency="BRL" />);
    const afternoon = screen.getByText('Narrativa · Tarde no Castelo').closest('details')!;
    expect(within(afternoon).getByText('conversa da tarde')).toBeInTheDocument();
    expect(within(afternoon).queryByText('hora de votar')).not.toBeInTheDocument();
    expect(within(screen.getByText('Narrativa · Mesa Redonda').closest('details')!).getByText('hora de votar')).toBeInTheDocument();
  });
});

describe('a reta final em ordem', () => {
  const events = [
    event({ text: 'A última mesa redonda. Restam 5.' }),
    event({ text: 'Com 3 voto(s), {user} foi banido(a).', playerIds: ['p0'] }),
    event({ kind: 'PLAYER', text: 'conversa antes do fogo' }),
    event({ text: 'O Fogo da Verdade. Restam 3.' }),
    event({ text: 'Com 2 voto(s), {user} foi banido(a).', playerIds: ['p1'] }),
    event({ text: 'Fim do jogo. Restam só dois: não há mais o que escolher.' }),
  ];

  it('uma etapa por vez, de cima para baixo, com quem saiu no título; as passadas ficam recolhidas', () => {
    render(<EndgameFeed events={events} rounds={[]} playersById={byId} foldPast />);
    const stages = screen.getAllByRole('group') as HTMLDetailsElement[];
    expect(stages.map((s) => s.querySelector('summary')!.textContent)).toEqual([
      '1. A última mesa redondaSaiu: Ana',
      '2. O Fogo da Verdade · rodada 1Saiu: Bia',
      '3. A revelação',
    ]);
    expect(stages.map((s) => s.open)).toEqual([false, true, true]);
    // O que se conversou depois da saída já é da rodada seguinte.
    expect(within(stages[1]).getByText('conversa antes do fogo')).toBeInTheDocument();
  });

  it('manual com dois: não há mais escolha, só avançar', async () => {
    const snapshot = at(fixtures.games.manual, '3:ENDGAME_ROUND_TABLE:antes');
    const state = snapshot.state as unknown as GameState;
    state.activePlayers = state.activePlayers.slice(0, 2);
    await open(snapshot);
    expect(screen.getByText(/Restam só dois: o jogo acabou/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Registrar/ })).not.toBeInTheDocument();
  });
});
