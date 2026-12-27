import type { AsOf } from './departures';
import type { GamePhase, SimulationEventKind } from './enums';
import type { DayHistory, Player, SimulationEventRecord } from './models';
import { fillTemplate, slotsOf, type Conversation, type ConversationPart } from './phrases';

export interface RenderedEvent {
  event: SimulationEventRecord;
  /** Participantes sem repetição, na ordem em que aparecem. */
  players: Player[];
  parts: ConversationPart[];
}

/**
 * Troca os marcadores do acontecimento pelos jogadores (mesma regra das frases).
 * Com `asOf`, cada um aparece como estava naquele momento (ver departures.ts).
 */
export function renderEvent(event: SimulationEventRecord, playersById: Map<string, Player>, asOf: AsOf = (p) => p): RenderedEvent {
  const slots = slotsOf(event.text);
  const players = slots.map((_, i) => playersById.get(event.playerIds[i]) ?? ({ id: event.playerIds[i] ?? String(i), name: '?' } as Player));
  const unique = players.filter((p, i) => players.findIndex((q) => q.id === p.id) === i).map((p) => asOf(p, event));
  return { event, players: unique, parts: fillTemplate(event.text, players) };
}

/** As suas conversas no modo Jogador: o que você falou e as respostas que recebeu. */
const TALK_KINDS: SimulationEventKind[] = ['PLAYER', 'REACTION'];

export function isTalk(event: SimulationEventRecord): boolean {
  return TALK_KINDS.includes(event.kind);
}

export function eventsOf(day: DayHistory | undefined, phase: GamePhase): SimulationEventRecord[] {
  // Os títulos dos momentos só dividem a narrativa (ver splitByMoment).
  return day?.events.filter((e) => e.phase === phase && e.kind !== 'MOMENT') ?? [];
}

/** A narrativa de uma fase, dividida pelos momentos do dia. Sem título (o que veio antes dele, ou temporadas antigas): null. */
export function splitByMoment(day: DayHistory, phase: GamePhase): { title: string | null; events: SimulationEventRecord[] }[] {
  const parts: { title: string | null; events: SimulationEventRecord[] }[] = [{ title: null, events: [] }];
  for (const e of day.events) {
    if (e.phase !== phase) continue;
    if (e.kind === 'MOMENT') parts.push({ title: e.text, events: [] });
    else parts.at(-1)!.events.push(e);
  }
  return parts.filter((p) => p.events.length);
}

/** Os acontecimentos do momento atual (cada momento é uma tela). */
export function momentEventsOf(day: DayHistory | undefined, phase: GamePhase, since = 0): SimulationEventRecord[] {
  return eventsOf(day, phase).filter((e) => e.sequence > since);
}

/** Falas da simulação no formato das conversas (arte do Instagram). */
export function eventsAsConversations(events: readonly SimulationEventRecord[], playersById: Map<string, Player>, kinds: SimulationEventKind[] = ['DIALOGUE']): Conversation[] {
  return events
    .filter((e) => kinds.includes(e.kind))
    .map((e) => {
      const { players, parts } = renderEvent(e, playersById);
      return { key: e.id, players, parts };
    });
}
