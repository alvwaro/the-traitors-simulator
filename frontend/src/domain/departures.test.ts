import { describe, expect, it } from 'vitest';
import { castAsOf } from './departures';
import type { GamePhase, PlayerStatus, SimulationEventKind } from './enums';
import type { DayHistory, Player, SimulationEventRecord } from './models';

const player = (id: string, status: PlayerStatus = 'ACTIVE', eliminatedDayId: string | null = null) => ({ id, name: id, status, eliminatedDayId }) as Player;

function event(dayId: string, phase: GamePhase, kind: SimulationEventKind, text: string, ...playerIds: string[]): SimulationEventRecord {
  return { id: `${dayId}:${text}`, seasonId: 's', dayId, phase, sequence: 0, kind, tone: null, text, playerIds, createdAt: '' };
}

const day = (id: string, events: SimulationEventRecord[]) => ({ day: { id }, events }) as unknown as DayHistory;

describe('a situação de cada um em cada ponto da história', () => {
  const debate = event('d1', 'ROUND_TABLE', 'DIALOGUE', '{user} acusou {user1}.', 'ana', 'bia');
  const vote = event('d1', 'ROUND_TABLE', 'VOTE', '{user} votou em {user1}.', 'bia', 'ana');
  const verdict = event('d1', 'ROUND_TABLE', 'REVEAL', 'Com 5 voto(s), {user} foi banido(a) e revelou: "Eu sou Fiel." O castelo errou.', 'bia');
  const words = event('d1', 'ROUND_TABLE', 'NARRATION', 'Nas últimas palavras, {user} apontou para {user1}.', 'bia', 'ana');
  const tower = event('d1', 'TRAITORS_MEETING', 'SECRET', 'Decisão tomada: {user} vai morrer esta noite.', 'caio');
  const crypt = event('d2', 'BREAKFAST', 'NARRATION', '{user} e {user1} se deitam nos caixões.', 'caio', 'ana');
  const body = event('d2', 'BREAKFAST', 'MURDER', 'Um caixão foi pregado: {user} não se levanta.', 'caio');
  const leaving = event('d2', 'BREAKFAST', 'REVEAL', '{user} reuniu todos no salão e anunciou que vai deixar o castelo por motivos pessoais.', 'duda');
  const mission = event('d2', 'MISSION', 'DIALOGUE', '{user} sente falta de {user1}.', 'ana', 'caio');
  const days = [day('d1', [debate, vote, verdict, words, tower]), day('d2', [crypt, body, leaving, mission])];

  const ana = player('ana');
  const bia = player('bia', 'BANISHED', 'd1');
  const caio = player('caio', 'MURDERED', 'd1');
  const duda = player('duda', 'WITHDRAWN', 'd2');
  const asOf = castAsOf({ days, players: [ana, bia, caio, duda] });
  const statusAt = (p: Player, events: SimulationEventRecord[]) => events.map((e) => asOf(p, e).status);

  it('banido(a): só a partir da revelação, nunca no debate nem nos votos', () => {
    expect(statusAt(bia, [debate, vote, verdict, words, crypt])).toEqual(['ACTIVE', 'ACTIVE', 'BANISHED', 'BANISHED', 'BANISHED']);
  });

  it('assassinado(a): nem na torre nem nos caixões; só quando o café descobre', () => {
    expect(statusAt(caio, [debate, tower, crypt, body, mission])).toEqual(['ACTIVE', 'ACTIVE', 'ACTIVE', 'MURDERED', 'MURDERED']);
  });

  it('quem deixou o castelo: só a partir do anúncio', () => {
    expect(statusAt(duda, [crypt, body, leaving, mission])).toEqual(['ACTIVE', 'ACTIVE', 'WITHDRAWN', 'WITHDRAWN']);
  });

  it('quem segue no jogo não muda, e um acontecimento fora da história (a prévia da missão) mostra a situação de agora', () => {
    expect(asOf(ana, debate)).toBe(ana);
    expect(asOf(bia, event('', 'MISSION', 'NARRATION', 'prévia', 'bia'))).toBe(bia);
  });

  it('saída que a narrativa ainda não contou: o dia dela inteiro é sem X; sem dia conhecido, vale a situação de agora', () => {
    const before = castAsOf({ days: [day('d1', [debate, tower])], players: [caio] });
    expect(before(caio, tower).status).toBe('ACTIVE');
    const later = castAsOf({ days: [day('d1', [debate, tower]), day('d2', [mission])], players: [caio] });
    expect(later(caio, mission).status).toBe('MURDERED');
    const unknown = player('eva', 'MURDERED');
    expect(castAsOf({ days, players: [unknown] })(unknown, debate)).toBe(unknown);
  });
});
