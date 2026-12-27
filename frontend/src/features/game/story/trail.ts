import type { PlayerRole, PlayerStatus } from '../../../domain/enums';
import type { DayHistory, Player, SeasonHistory, TraitorMeetingRecord } from '../../../domain/models';
import { publicDeathIn } from '../../../domain/special';
import { toRoman } from '../../../lib/format';

/** O que aconteceu com alguém num ponto da trilha da temporada. */
export type TrailEventKind =
  /** Começou o jogo como Traidor(a). */
  | 'TRAITOR'
  /** Aceitou o convite (ou o ultimato) e virou Traidor(a). */
  | 'RECRUITED'
  /** Recusou o convite para trair e continuou Fiel. */
  | 'DECLINED'
  | 'MURDERED'
  /** Era o alvo dos Traidores, mas o escudo salvou. */
  | 'SAVED'
  | 'BANISHED'
  | 'WITHDRAWN'
  | 'WINNER'
  /** Chegou ao fim sem o prêmio: havia Traidor(a) entre os finalistas. */
  | 'FINALIST';

export interface TrailEvent {
  kind: TrailEventKind;
  /** O retrato do momento: o X só aparece em quem foi assassinado(a) ou banido(a) ali. */
  player: Player;
  /** Papel revelado (banido(a), quem deixou o jogo, finalistas). Ausente: saiu sem revelar. */
  role?: PlayerRole;
  /** O convite foi um ultimato (aceito: recrutado(a); recusado: assassinado(a)). */
  ultimatum?: boolean;
}

/** Um ponto da trilha: o início (os Traidores), um dia do jogo, a Mesa Final ou a Grande Final (quem venceu). */
export interface TrailStep {
  key: string;
  kind: 'start' | 'day' | 'end';
  /** "Início", "Dia III", "Mesa Final", "Grande Final". */
  label: string;
  events: TrailEvent[];
}

const as = (player: Player, status: PlayerStatus): Player => ({ ...player, status });

/** O papel que a mesa ficou sabendo (quem saiu sem revelar não entrega o papel). */
const revealed = (player: Player, role: PlayerRole = player.role): PlayerRole | undefined => (player.roleHidden ? undefined : role);

/** Os banidos das mesas do dia de um tipo (a mesa redonda ou as rodadas da Mesa Final), na ordem das rodadas. */
function banishments(day: DayHistory, kind: 'REGULAR' | 'ENDGAME', byId: ReadonlyMap<string, Player>): TrailEvent[] {
  return day.roundTables.flatMap((table): TrailEvent[] => {
    const banished = table.kind === kind && table.banishedPlayerId ? byId.get(table.banishedPlayerId) : undefined;
    if (!banished) return [];
    return [{ kind: 'BANISHED', player: as(banished, 'BANISHED'), role: revealed(banished, table.revealedRole ?? banished.role) }];
  });
}

/**
 * O que aconteceu num dia, na ordem do jogo: quem deixou o castelo (no café da manhã), quem morreu no funeral
 * (na missão), o banido da mesa redonda e a noite. A Mesa Final fica num ponto à parte.
 */
function dayEvents(day: DayHistory, players: readonly Player[], byId: ReadonlyMap<string, Player>): TrailEvent[] {
  const events: TrailEvent[] = players
    .filter((p) => p.status === 'WITHDRAWN' && p.eliminatedDayId === day.day.id)
    .map((p) => ({ kind: 'WITHDRAWN', player: p, role: revealed(p) }));
  const buried = byId.get(publicDeathIn(day) ?? '');
  if (buried) events.push({ kind: 'MURDERED', player: as(buried, 'MURDERED') });
  events.push(...banishments(day, 'REGULAR', byId));

  const meeting = day.traitorsMeeting;
  return meeting ? [...events, ...nightEvents(meeting, byId)] : events;
}

/** A noite: o convite dos Traidores (aceito ou recusado) e, depois, o assassinato (ou o escudo que salvou o alvo). */
function nightEvents(meeting: TraitorMeetingRecord, byId: ReadonlyMap<string, Player>): TrailEvent[] {
  const events: TrailEvent[] = [];
  for (const r of meeting.recruitments) {
    const target = byId.get(r.targetId);
    // Ultimato recusado é o assassinato da noite: entra logo abaixo, como assassinato.
    if (!target || (r.isUltimatum && r.outcome === 'DECLINED')) continue;
    if (r.outcome === 'DECLINED') events.push({ kind: 'DECLINED', player: as(target, 'ACTIVE') });
    else events.push({ kind: 'RECRUITED', player: as(target, 'ACTIVE'), ...(r.isUltimatum && { ultimatum: true }) });
  }
  const murder = meeting.murder;
  const victim = murder && byId.get(murder.targetId);
  if (!murder || !victim) return events;
  if (murder.outcome !== 'SUCCESS') return [...events, { kind: 'SAVED', player: as(victim, 'ACTIVE') }];
  const ultimatum = meeting.recruitments.some((r) => r.targetId === victim.id && r.isUltimatum);
  return [...events, { kind: 'MURDERED', player: as(victim, 'MURDERED'), ...(ultimatum && { ultimatum: true }) }];
}

/** Quem chegou ao fim: os vencedores e, se os Traidores venceram, os Fiéis que saíram sem nada. */
function endEvents(history: SeasonHistory, byId: ReadonlyMap<string, Player>): TrailEvent[] {
  const winnerIds = new Set(history.winners.map((w) => w.playerId));
  const winners = history.winners.flatMap((w): TrailEvent[] => {
    const p = byId.get(w.playerId);
    return p ? [{ kind: 'WINNER', player: as(p, 'ACTIVE'), role: revealed(p) }] : [];
  });
  if (history.season.status !== 'FINISHED') return winners;
  const finalists = history.players
    .filter((p) => p.status === 'ACTIVE' && !winnerIds.has(p.id))
    .map((p): TrailEvent => ({ kind: 'FINALIST', player: p, role: revealed(p) }));
  return [...winners, ...finalists];
}

/**
 * A trilha da temporada, em ordem: quem começou como Traidor(a), cada dia com quem saiu (banido(a),
 * assassinado(a), quem deixou o jogo), quem foi recrutado(a) ou escapou pelo escudo, os banidos da
 * Mesa Final e quem chegou ao fim. Dias sem acontecimentos ficam de fora.
 */
export function seasonTrail(history: SeasonHistory): TrailStep[] {
  const byId = new Map(history.players.map((p) => [p.id, p]));
  const steps: TrailStep[] = [];

  const originals = history.players.filter((p) => p.isOriginalTraitor);
  if (originals.length > 0) {
    steps.push({ key: 'start', kind: 'start', label: 'Início', events: originals.map((p) => ({ kind: 'TRAITOR', player: as(p, 'ACTIVE') })) });
  }

  for (const day of [...history.days].sort((a, b) => a.day.number - b.day.number)) {
    const events = dayEvents(day, history.players, byId);
    if (events.length > 0) steps.push({ key: day.day.id, kind: 'day', label: `Dia ${toRoman(day.day.number)}`, events });
    const final = banishments(day, 'ENDGAME', byId);
    if (final.length > 0) steps.push({ key: `${day.day.id}-final`, kind: 'day', label: 'Mesa Final', events: final });
  }

  const end = endEvents(history, byId);
  if (end.length > 0) steps.push({ key: 'end', kind: 'end', label: 'Grande Final', events: end });
  return steps;
}
