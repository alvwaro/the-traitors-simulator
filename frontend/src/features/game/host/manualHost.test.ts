import { blindfoldCue, type HostMoment } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { ALAN, recorded, remark, todayOf, type Recorded } from '../../../test/hosted';
import { manualHostEvents } from './manualHost';

const at = (label: string, host: Parameters<typeof recorded>[2] = ALAN) => recorded('manual', (s) => s.label === label, host);
const told = (s: Recorded) => manualHostEvents(s.state, s.history);

const MOMENTS: HostMoment[] = ['MURDER', 'NO_MURDER', 'MISSION', 'TABLE', 'LAST_TABLE', 'FIRE', 'VERDICT', 'FAITHFUL_WIN', 'TRAITORS_WIN'];

/** De qual momento é cada fala. `turn`: a vez no roteiro (na mesa final, cada rodada conta). */
function momentsOf(s: Recorded, { victimId, turn }: { victimId?: string; turn?: number } = {}) {
  return told(s).map(({ text }) => MOMENTS.find((moment) => remark(s, moment, victimId, turn).text === text));
}

describe('as falas de quem apresenta na temporada manual', () => {
  it('só existem na manual, com alguém na apresentação e uma fase aberta', () => {
    expect(told(at('1:ARRIVAL:antes', null))).toEqual([]);
    expect(told(at('setup'))).toEqual([]);
    expect(told(recorded('automatic', (s) => s.state.phase === 'ARRIVAL'))).toEqual([]);
  });

  it('a chegada: os portões, a cena inteira e o prêmio sem os centavos; recarregar não muda nada', () => {
    const s = at('1:ARRIVAL:antes');
    Object.assign(s.state.season, { currency: 'GBP', maxPrizePot: 120_000 });
    const events = told(s);
    expect(events[0]).toMatchObject({ kind: 'NARRATION', sequence: 1, phase: 'ARRIVAL', dayId: todayOf(s).day.id, text: expect.stringContaining('9 desconhecidos') });
    expect(events.slice(1).every((e) => e.kind === 'HOST')).toBe(true);
    expect(events.filter((e) => /£\s120\.000(?!,)/.test(e.text))).toHaveLength(1);
    expect(told(s)).toEqual(events);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  });

  it('a escolha: antes, só até os passos; depois, os toques e o fim da cena', () => {
    const before = told(at('1:TRAITOR_SELECTION:antes'));
    const s = at('1:TRAITOR_SELECTION:depois');
    const after = told(s);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(before.some((e) => e.kind === 'SECRET' || blindfoldCue(e.text) === 'OFF')).toBe(false);
    const traitors = s.state.activePlayers.filter((p) => p.role === 'TRAITOR').map((p) => p.id);
    expect(traitors.length).toBeGreaterThan(0);
    expect(after.filter((e) => e.kind === 'SECRET').map((e) => e.playerIds[0])).toEqual(traitors);
    expect(after.filter((e) => blindfoldCue(e.text) === 'OFF')).toHaveLength(1);
    expect(after.at(-1)!.kind).toBe('HOST');
  });

  it('a torre só tem cena na primeira noite, e só os Traidores ouvem', () => {
    const first = told(at('1:TRAITORS_MEETING:antes'));
    expect(first.length).toBeGreaterThan(1);
    expect(first.every((e) => e.kind === 'HOST' && e.isPrivate)).toBe(true);
    expect(told(at('2:TRAITORS_MEETING:antes'))).toEqual([]);
  });

  it('o café comenta a noite: quem morreu, ou que ninguém morreu', () => {
    const s = at('2:BREAKFAST:antes');
    const { murder } = s.history.days[0].traitorsMeeting!;
    expect(murder!.outcome).toBe('SUCCESS');
    expect(momentsOf(s, { victimId: murder!.targetId })).toEqual(['MURDER']);
    // Só vai junto quem morreu, e só quando a fala cita o nome.
    const [news] = told(s);
    expect(news.playerIds).toEqual(news.text.includes('{user}') ? [murder!.targetId] : []);

    s.history.days[0].traitorsMeeting!.murder = null;
    expect(momentsOf(s)).toEqual(['NO_MURDER']);
  });

  it('na missão, na mesa e na reta final, uma fala só', () => {
    expect(momentsOf(at('2:MISSION:antes'))).toEqual(['MISSION']);
    expect(momentsOf(at('2:ROUND_TABLE:antes'))).toEqual(['TABLE']);
    const final = at('3:ENDGAME_ROUND_TABLE:antes');
    todayOf(final).roundTables = [];
    expect(momentsOf(final)).toEqual(['LAST_TABLE']);
    // Depois da última mesa, cada rodada é do Fogo da Verdade.
    todayOf(final).roundTables = [{ kind: 'ENDGAME' }] as never;
    expect(momentsOf(final, { turn: final.state.day! + 1 })).toEqual(['FIRE']);
  });

  it('na final, o veredito e quem venceu', () => {
    const s = at('final');
    const traitor = s.history.players.find((p) => p.role === 'TRAITOR')!;
    const faithful = s.history.players.find((p) => p.role === 'FAITHFUL')!;
    const winning = (...ids: string[]) => {
      s.state.winners = ids.map((playerId) => ({ playerId })) as never;
      return momentsOf(s);
    };
    expect(winning()).toEqual(['VERDICT']);
    expect(winning(faithful.id)).toEqual(['VERDICT', 'FAITHFUL_WIN']);
    expect(winning(faithful.id, traitor.id)).toEqual(['VERDICT', 'TRAITORS_WIN']);
  });
});
