import { render, screen, within } from '@testing-library/react';
import { domToPng } from 'modern-screenshot';
import { describe, expect, it, vi } from 'vitest';
import type { PlayerRole } from '../../../domain/enums';
import type { DayHistory, Player, RoundTableRecord, SeasonHistory, TraitorMeetingRecord } from '../../../domain/models';
import { FakeApi, findSnapshot, fixtures } from '../../../test/fakeApi';
import { renderApp, settled } from '../../../test/render';
import { StoryCard } from './StoryCard';
import { entryText, stepHeight, TRAIL_HEIGHT, trailLayout } from './TrailScene';
import { seasonTrail, type TrailStep } from './trail';

const player = (id: string, name: string, extra: Partial<Player> = {}): Player => ({
  id,
  seasonId: 's',
  characterId: null,
  isHuman: false,
  name,
  imageUrl: null,
  behaviorIds: [],
  role: 'FAITHFUL',
  isOriginalTraitor: false,
  status: 'ACTIVE',
  eliminatedDayId: null,
  createdAt: '2026-01-01T00:00:00Z',
  ...extra,
});

const table = (dayId: string, kind: 'REGULAR' | 'ENDGAME', banishedPlayerId: string | null, revealedRole: PlayerRole | null = 'FAITHFUL'): RoundTableRecord => ({
  id: `${dayId}-${kind}-${banishedPlayerId}`,
  dayId,
  kind,
  sequence: 1,
  banishedPlayerId,
  votes: [],
  endgameVotes: [],
  chests: [],
  notes: null,
  revealedRole,
  createdAt: '2026-01-01T00:00:00Z',
});

const meeting = (dayId: string, murder: TraitorMeetingRecord['murder'], recruitments: TraitorMeetingRecord['recruitments'] = []): TraitorMeetingRecord => ({
  id: `${dayId}-m`,
  dayId,
  murder,
  recruitments,
  notes: null,
  createdAt: '2026-01-01T00:00:00Z',
});

const day = (number: number, extra: Partial<DayHistory> = {}): DayHistory => ({
  day: { id: `d${number}`, seasonId: 's', number, title: null, createdAt: '2026-01-01T00:00:00Z' },
  phases: [],
  missions: [],
  roundTables: [],
  traitorsMeeting: null,
  events: [],
  ...extra,
});

const season = (players: Player[], days: DayHistory[], winners: string[], status: 'FINISHED' | 'IN_PROGRESS' = 'FINISHED'): SeasonHistory => ({
  season: { id: 's', name: 'Temporada de Teste', status } as SeasonHistory['season'],
  prizePot: 0,
  prizeTransactions: [],
  players,
  winners: winners.map((playerId) => ({ seasonId: 's', playerId, prizeShare: 1000 })),
  // fora de ordem de propósito: a trilha segue o número do dia
  days: [...days].reverse(),
});

/** A trilha em texto: cada ponto com [o que aconteceu, quem, o papel revelado]. */
const summary = (steps: TrailStep[]) => steps.map((s) => [s.label, s.events.map((e) => [e.kind, e.player.name, ...(e.role ? [e.role] : [])])]);

/**
 * Uma temporada com tudo: Traidores originais, desistência, escudo, convite recusado, ultimato aceito e recusado,
 * banido(a) sem revelar o papel, um dia sem nada, a Mesa Final e os Traidores vencendo.
 */
function fullSeason() {
  const ana = player('a', 'Ana', { role: 'TRAITOR', isOriginalTraitor: true });
  const bia = player('b', 'Bia', { role: 'TRAITOR', isOriginalTraitor: true, status: 'BANISHED', eliminatedDayId: 'd5' });
  const caio = player('c', 'Caio', { status: 'MURDERED', eliminatedDayId: 'd1' });
  const dani = player('d', 'Dani', { status: 'BANISHED', eliminatedDayId: 'd2' });
  const edu = player('e', 'Edu', { status: 'WITHDRAWN', eliminatedDayId: 'd2' });
  const fabi = player('f', 'Fabi');
  const gui = player('g', 'Gui', { role: 'TRAITOR', status: 'BANISHED', eliminatedDayId: 'd5', roleHidden: true });
  const hugo = player('h', 'Hugo', { status: 'MURDERED', eliminatedDayId: 'd3' });
  const iris = player('i', 'Iris', { status: 'BANISHED', eliminatedDayId: 'd5' });
  const juca = player('j', 'Juca');
  const days = [
    day(1, { traitorsMeeting: meeting('d1', { id: 'm1', targetId: caio.id, outcome: 'SUCCESS' }) }),
    day(2, {
      roundTables: [table('d2', 'REGULAR', dani.id)],
      traitorsMeeting: meeting('d2', { id: 'm2', targetId: fabi.id, outcome: 'BLOCKED_BY_SHIELD' }, [{ id: 'r1', targetId: juca.id, isUltimatum: false, outcome: 'DECLINED' }]),
    }),
    // ultimato recusado: vira o assassinato da noite (sem aparecer como convite recusado)
    day(3, {
      traitorsMeeting: meeting('d3', { id: 'm3', targetId: hugo.id, outcome: 'SUCCESS' }, [
        { id: 'r2', targetId: hugo.id, isUltimatum: true, outcome: 'DECLINED' },
        { id: 'r3', targetId: gui.id, isUltimatum: true, outcome: 'ACCEPTED' },
      ]),
    }),
    day(4),
    day(5, {
      roundTables: [table('d5', 'ENDGAME', iris.id), table('d5', 'ENDGAME', gui.id, null), table('d5', 'ENDGAME', null, null), table('d5', 'ENDGAME', bia.id, 'TRAITOR')],
    }),
  ];
  return { players: { ana, bia, caio, dani, edu, fabi, gui, hugo, iris, juca }, history: season([ana, bia, caio, dani, edu, fabi, gui, hugo, iris, juca], days, [ana.id]) };
}

describe('trilha da temporada (ordem cronológica)', () => {
  it('conta a temporada gravada: os Traidores do início, cada dia, a Mesa Final e quem venceu', () => {
    const steps = seasonTrail(fixtures.fullHistory as SeasonHistory);
    expect(summary(steps)).toEqual([
      ['Início', [['TRAITOR', 'Jogador 1 (4)']]],
      ['Dia I', [['MURDERED', 'Jogador 5 (4)']]],
      ['Dia II', [['BANISHED', 'Jogador 9 (4)', 'FAITHFUL'], ['RECRUITED', 'Jogador 2 (4)'], ['MURDERED', 'Jogador 8 (4)']]],
      ['Dia III', [['BANISHED', 'Jogador 3 (4)', 'FAITHFUL'], ['MURDERED', 'Jogador 10 (4)']]],
      ['Mesa Final', [['BANISHED', 'Jogador 7 (4)', 'FAITHFUL'], ['BANISHED', 'Jogador 1 (4)', 'TRAITOR'], ['BANISHED', 'Jogador 2 (4)', 'TRAITOR']]],
      ['Grande Final', [['WINNER', 'Jogador 4 (4)', 'FAITHFUL'], ['WINNER', 'Jogador 6 (4)', 'FAITHFUL']]],
    ]);
    // o recrutamento foi por ultimato
    expect(steps[2].events[1]).toMatchObject({ kind: 'RECRUITED', ultimatum: true });
  });

  it('cada retrato mostra o momento: o X só em quem saiu ali; antes disso, no castelo', () => {
    const steps = seasonTrail(fixtures.fullHistory as SeasonHistory);
    const status = (label: string) => steps.find((s) => s.label === label)!.events.map((e) => e.player.status);
    expect(status('Início')).toEqual(['ACTIVE']); // Jogador 1 foi banido no fim, mas começou no castelo
    expect(status('Dia II')).toEqual(['BANISHED', 'ACTIVE', 'MURDERED']);
    expect(status('Grande Final')).toEqual(['ACTIVE', 'ACTIVE']);
  });

  it('a ordem de cada dia: quem deixou o jogo, a mesa e a noite (o convite antes do assassinato)', () => {
    const { history } = fullSeason();
    expect(summary(seasonTrail(history))).toEqual([
      ['Início', [['TRAITOR', 'Ana'], ['TRAITOR', 'Bia']]],
      ['Dia I', [['MURDERED', 'Caio']]],
      ['Dia II', [['WITHDRAWN', 'Edu', 'FAITHFUL'], ['BANISHED', 'Dani', 'FAITHFUL'], ['DECLINED', 'Juca'], ['SAVED', 'Fabi']]],
      ['Dia III', [['RECRUITED', 'Gui'], ['MURDERED', 'Hugo']]],
      // o dia IV não teve nada; na Mesa Final, Gui saiu sem revelar o papel e uma rodada foi unânime
      ['Mesa Final', [['BANISHED', 'Iris', 'FAITHFUL'], ['BANISHED', 'Gui'], ['BANISHED', 'Bia', 'TRAITOR']]],
      ['Grande Final', [['WINNER', 'Ana', 'TRAITOR'], ['FINALIST', 'Fabi', 'FAITHFUL'], ['FINALIST', 'Juca', 'FAITHFUL']]],
    ]);
    const third = seasonTrail(history).find((s) => s.label === 'Dia III')!;
    expect(third.events.map((e) => e.ultimatum)).toEqual([true, true]);
  });

  it('com a temporada em andamento, não há final; sem nada registrado, a trilha fica vazia', () => {
    const { players } = fullSeason();
    const ongoing = season([players.ana, players.caio], [day(1, { traitorsMeeting: meeting('d1', { id: 'm', targetId: players.caio.id, outcome: 'SUCCESS' }) })], [], 'IN_PROGRESS');
    expect(summary(seasonTrail(ongoing))).toEqual([
      ['Início', [['TRAITOR', 'Ana']]],
      ['Dia I', [['MURDERED', 'Caio']]],
    ]);
    expect(seasonTrail(season([player('x', 'Xu')], [day(1)], [], 'IN_PROGRESS'))).toEqual([]);
  });

  it('convite comum aceito vira Traidor(a); vencedor fora do elenco não entra', () => {
    const ana = player('a', 'Ana', { role: 'TRAITOR' });
    const steps = seasonTrail(season([ana], [day(1, { traitorsMeeting: meeting('d1', null, [{ id: 'r', targetId: ana.id, isUltimatum: false, outcome: 'ACCEPTED' }]) })], [ana.id, 'sumiu']));
    expect(summary(steps)).toEqual([
      ['Dia I', [['RECRUITED', 'Ana']]],
      ['Grande Final', [['WINNER', 'Ana', 'TRAITOR']]],
    ]);
    expect(entryText(steps[0].events[0])).toMatchObject({ action: 'Recrutado(a)', detail: 'virou Traidor(a)' });
    // Finalista sem prêmio é sempre Fiel pelas regras; se não for, a arte diz o papel de verdade.
    expect(entryText({ kind: 'FINALIST', player: ana, role: 'TRAITOR' }).detail).toBe('Traidor(a) · sem prêmio');
  });
});

/** Uma trilha de mentira: `perDay` acontecimentos em cada um de `days` dias, mais o início e o final. */
function fakeTrail(days: number, perDay: number, name = 'Nome'): TrailStep[] {
  const event = (i: number) => ({ kind: 'MURDERED' as const, player: player(`p${i}`, `${name} ${i}`) });
  const step = (key: string, count: number): TrailStep => ({ key, kind: 'day', label: key, events: Array.from({ length: count }, (_, i) => event(i)) });
  return [step('start', 3), ...Array.from({ length: days }, (_, d) => step(`d${d}`, perDay)), step('end', 3)];
}

describe('a trilha cabe na arte', () => {
  it.each([
    [1, 1],
    [3, 2],
    [8, 2],
    [12, 3],
    [16, 3],
    [20, 4],
  ])('com %i dias de %i acontecimentos: até três colunas, em ordem, sem passar da altura', (days, perDay) => {
    const steps = fakeTrail(days, perDay);
    const layout = trailLayout(steps);
    expect(layout.columns.length).toBeLessThanOrEqual(3);
    expect(layout.columns.every((c) => c.length > 0)).toBe(true);
    expect(layout.columns.flat()).toEqual(steps);
    expect(layout.height).toBeLessThanOrEqual(TRAIL_HEIGHT + 0.01);
    expect(layout.width * layout.columns.length).toBeLessThanOrEqual(480);
  });

  it('pouca coisa: maior e em menos colunas; muita coisa: três colunas, menor', () => {
    const small = trailLayout(fakeTrail(1, 1));
    expect(small.scale).toBeGreaterThan(1.4);
    expect(small.columns.length).toBeLessThanOrEqual(2);
    const big = trailLayout(fakeTrail(16, 3));
    expect(big.columns).toHaveLength(3);
    expect(big.scale).toBeLessThan(1);
  });

  it('nomes longos vão em duas linhas quando a coluna é estreita (e a altura conta com isso)', () => {
    const long = fakeTrail(12, 3, 'Maria Eduarda dos Santos');
    const layout = trailLayout(long);
    expect(layout.nameMax).toBeLessThan('Maria Eduarda dos Santos 1'.length);
    expect(stepHeight(long[1], layout.nameMax)).toBeGreaterThan(stepHeight(long[1]));
    expect(layout.height).toBeLessThanOrEqual(TRAIL_HEIGHT + 0.01);
  });
});

describe('arte da ordem cronológica', () => {
  it('mostra cada ponto da trilha e o que aconteceu com cada um', () => {
    const { history } = fullSeason();
    const { container } = render(<StoryCard scene={{ kind: 'trail', steps: seasonTrail(history) }} seasonName="Temporada de Teste" currency="BRL" />);
    const text = container.textContent ?? '';
    for (const piece of ['Ordem cronológica', 'Temporada de Teste', 'Início', 'Dia I', 'Dia II', 'Dia III', 'Mesa Final', 'Grande Final']) {
      expect(screen.getByText(piece)).toBeInTheDocument();
    }
    expect(text).not.toContain('Dia IV');
    for (const [name, action, detail] of [
      ['Ana', 'Traidor(a)', 'original'],
      ['Edu', 'Deixou o jogo', 'era Fiel'],
      ['Juca', 'Rejeitou', 'o convite para trair'],
      ['Fabi', 'Salvo(a)', 'pelo escudo'],
      ['Gui', 'Recrutado(a)', 'aceitou o ultimato'],
      ['Hugo', 'Assassinado(a)', 'recusou o ultimato'],
      ['Bia', 'Banido(a)', 'era Traidor(a)'],
      ['Gui', 'Banido(a)', 'não revelou o papel'],
    ]) {
      const entry = screen.getAllByText(name).map((n) => n.parentElement!).find((t) => within(t).queryByText(action));
      expect(entry, `${name}: ${action}`).toBeDefined();
      expect(within(entry!).getByText(detail)).toBeInTheDocument();
    }
    expect(screen.getAllByText('Venceu')).toHaveLength(1);
    expect(screen.getAllByText('Fiel · sem prêmio')).toHaveLength(2);
  });

  it('nome longo numa coluna estreita: em duas linhas, sem cortar', () => {
    const steps = fakeTrail(12, 3, 'Maria Eduarda dos Santos');
    render(<StoryCard scene={{ kind: 'trail', steps }} seasonName="Temporada" currency="BRL" />);
    expect(screen.getAllByText('Maria Eduarda').length).toBeGreaterThan(0);
    expect(screen.getAllByText('dos Santos 1').length).toBeGreaterThan(0);
  });

  it('sem nada registrado ainda, avisa', () => {
    render(<StoryCard scene={{ kind: 'trail', steps: [] }} seasonName="Temporada" currency="BRL" />);
    expect(screen.getByText('Nada aconteceu ainda.')).toBeInTheDocument();
  });
});

describe('botão "Estilizar ordem cronológica"', () => {
  const manual = (label: string) => structuredClone(findSnapshot(fixtures.games.manual, (s) => s.label === label));
  const lastArt = () => (vi.mocked(domToPng).mock.calls.at(-1)?.[0] as HTMLElement | undefined)?.textContent ?? '';

  async function open(label: string) {
    const api = new FakeApi();
    api.snapshot = manual(label);
    const view = renderApp(`/temporadas/${api.snapshot.details.id}`, api);
    await settled();
    return view;
  }

  it('só aparece quando a temporada acaba', async () => {
    await open('3:ENDGAME_ROUND_TABLE:antes');
    expect(screen.getByRole('button', { name: 'Estilizar elenco atualizado' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Estilizar ordem cronológica' })).not.toBeInTheDocument();
  });

  it('no fim, gera a arte da temporada inteira', async () => {
    const { user } = await open('final');
    await user.click(screen.getByRole('button', { name: 'Estilizar ordem cronológica' }));
    const preview = await screen.findByRole('dialog', { name: 'Arte para o story' });
    expect(within(preview).getByRole('img', { name: 'Arte do story: Ordem cronológica' })).toBeInTheDocument();
    expect(within(preview).getByRole('link', { name: 'Baixar imagem' }).getAttribute('download')).toMatch(/-ordem-cronologica\.png$/);
    const art = lastArt();
    expect(art).toContain('Ordem cronológica');
    expect(art).toMatch(/Início.*Traidor\(a\)original/);
    expect(art).toMatch(/Dia II.*Banido\(a\)era Fiel.*Assassinado\(a\)/);
    // Os Traidores venceram: os Fiéis que chegaram ao fim saem sem prêmio.
    expect(art).toMatch(/Grande Final.*Venceu.*Finalista/);
  });
});
