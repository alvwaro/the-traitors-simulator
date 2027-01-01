import { arrivalScene, conclaveScene, hostRemark, selectionScene, SHOULDER_TAP, type HostLine, type HostMoment } from '@traitors/shared';
import type { GamePhase, PlayerRole, SimulationEventKind } from '../domain/enums';
import type { DayHistory, GameState, Host, SeasonHistory, SimulationEventRecord } from '../domain/models';
import { findSnapshot, fixtures, HOSTS, type Snapshot } from './fakeApi';

/** Uma temporada gravada, com os tipos que a tela usa. */
export type Recorded = Snapshot & { state: GameState; history: SeasonHistory };

export const [ALAN, CLAUDIA] = HOSTS;

type Line = HostLine & { kind?: SimulationEventKind };
const tap = (playerId: string): Line => ({ kind: 'SECRET', text: SHOULDER_TAP, playerIds: [playerId] });

/** Uma gravação (cópia) que satisfaz a condição, com alguém na apresentação. */
export function recorded(mode: 'manual' | 'automatic' | 'player', test: (s: Recorded) => boolean, host: Host | null = ALAN): Recorded {
  const snapshot = structuredClone(findSnapshot(fixtures.games[mode], (s) => test(s as Recorded))) as Recorded;
  snapshot.state.season.host = host;
  return snapshot;
}

export function todayOf(s: Recorded): DayHistory {
  return s.history.days.find((d) => d.day.number === s.state.day)!;
}

/** A história da fase de agora, sem as conversas do jogador. */
export const storyOf = (s: Recorded): SimulationEventRecord[] => todayOf(s).events.filter((e) => e.phase === s.state.phase && e.kind !== 'PLAYER' && e.kind !== 'REACTION');

export const nameOf = (s: Recorded, id: string): string => s.history.players.find((p) => p.id === id)!.name;

/** As linhas no formato em que a API devolve os acontecimentos da fase de agora. */
export function eventsFrom(s: Recorded, lines: readonly Line[]): SimulationEventRecord[] {
  const { day } = todayOf(s);
  return lines.map(({ kind = 'HOST', text, playerIds, isPrivate = false }, i) => ({
    id: `fala-${s.state.phase}-${i}`,
    seasonId: s.state.season.id,
    dayId: day.id,
    phase: s.state.phase as GamePhase,
    sequence: i + 1,
    kind,
    tone: null,
    text,
    playerIds,
    isPrivate,
    createdAt: day.createdAt,
  }));
}

/** Reescreve a história da fase de agora (o resto do dia fica como foi gravado). */
export function retell(s: Recorded, tell: (story: SimulationEventRecord[]) => SimulationEventRecord[]): Recorded {
  const today = todayOf(s);
  const phase = s.state.phase;
  today.events = [...today.events.filter((e) => e.phase !== phase), ...tell(today.events.filter((e) => e.phase === phase))];
  return s;
}

/** A chegada já simulada: os portões, a cena em frente ao castelo e, depois, o elenco se conhecendo. */
export function arrival(mode: 'automatic' | 'player', host: Host = ALAN): Recorded {
  const s = recorded(mode, (r) => r.state.phase === 'ARRIVAL' && r.state.phaseSimulated, host);
  const scene = arrivalScene({ persona: host.persona, seed: s.state.season.id, playerIds: s.state.activePlayers.map((p) => p.id), humanId: s.state.player?.playerId });
  return retell(s, (story) => {
    const gates = story.filter((e) => e.kind === 'NARRATION').slice(0, 1);
    return [...gates, ...eventsFrom(s, scene), ...story.filter((e) => !gates.includes(e))];
  });
}

/** A escolha dos Traidores já simulada: quem assiste vê cada toque; quem joga (de venda) só sabe do próprio ombro. */
export function selection(mode: 'automatic' | 'player', host: Host = ALAN, role: PlayerRole = 'TRAITOR'): Recorded {
  const s = recorded(mode, (r) => r.state.phase === 'TRAITOR_SELECTION' && r.state.phaseSimulated, host);
  const me = s.state.player;
  if (me) Object.assign(me, { role, fellowTraitorIds: role === 'TRAITOR' ? me.fellowTraitorIds : [] });
  const { before, steps, pause, passed, after } = selectionScene({
    persona: host.persona,
    seed: s.state.season.id,
    playerIds: s.state.activePlayers.map((p) => p.id),
    humanId: me?.playerId,
  });
  return retell(s, (story) => {
    const traitors = story.filter((e) => e.text === SHOULDER_TAP).map((e) => e.playerIds[0]);
    const mine: Line[] = me ? [...pause, ...(role === 'TRAITOR' ? [{ ...tap(me.playerId), isPrivate: true }] : passed)] : [];
    const seen = me ? mine : traitors.map(tap);
    return eventsFrom(s, [...before, steps[0], steps[1], ...seen, steps[2], ...after]);
  });
}

/** O café já simulado, com alguém que não desceu. Sem o drama, a história vem inteira. */
export function breakfast(mode: 'automatic' | 'player', { host = null, drama = false }: { host?: Host | null; drama?: boolean } = {}): Recorded {
  const s = recorded(mode, (r) => r.state.phase === 'BREAKFAST' && r.state.phaseSimulated && !r.state.player?.canTalk && todayOf(r).events.some((e) => e.kind === 'MURDER'), host);
  s.state.season.drama = drama;
  return s;
}

/** Uma fala só, de um momento depois da abertura. */
export const remark = (s: Recorded, moment: HostMoment, victimId?: string, turn = s.state.day!): Line =>
  hostRemark({ persona: s.state.season.host!.persona, seed: s.state.season.id, moment, turn, victimId, count: s.state.activePlayers.length });

/** O primeiro encontro na torre, que só os Traidores ouvem. */
export const towerLines = (s: Recorded, traitorIds: string[]): Line[] =>
  conclaveScene({ persona: s.state.season.host!.persona, seed: s.state.season.id, traitors: traitorIds.length }).map((line) => ({ ...line, playerIds: traitorIds, isPrivate: true }));
