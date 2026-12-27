import { CASTLE_ROOMS, CastleRoom, RoomId } from '@traitors/shared';
import { GamePhase } from '../enums';
import { AllianceGroup } from './alliances';
import { chance, clamp, seededRng, shuffle, weightedPick } from './random';
import { isTraitor, SimPlayer } from './traits';

/**
 * Cômodos do castelo (modo Jogador, opcional): em cada momento de conversa, os personagens se espalham pelos
 * cômodos abertos e o jogador escolhe aonde ir; só fala com quem estiver lá.
 */
export interface RoomPlacement {
  day: number;
  phase: GamePhase;
  /** Cômodos abertos neste momento. */
  open: RoomId[];
  /** Onde cada personagem está (o jogador não entra aqui: ele escolhe). */
  where: Record<string, RoomId>;
}

/** O gosto de cada um por um cômodo: quem gosta de gente vai para a cozinha, o desconfiado sai para os jardins... */
const TASTE: Record<RoomId, (p: SimPlayer) => number> = {
  BREAKFAST_ROOM: (p) => 1 + p.traits.sociability / 120,
  LIBRARY: (p) => 0.8 + p.traits.insight / 100 + p.traits.influence / 200,
  // A sala secreta atrai quem esconde o jogo (e, um pouco mais, os traidores).
  SECRET_ROOM: (p) => 0.3 + p.traits.deception / 110 + (isTraitor(p) ? 0.3 : 0),
  KITCHEN: (p) => 0.9 + p.traits.sociability / 100,
  BILLIARDS: (p) => 0.7 + p.traits.aggression / 140,
  DRAWING_ROOM: (p) => 0.9 + p.traits.conformity / 140,
  GARDENS: (p) => 0.7 + p.traits.paranoia / 100,
  COURTYARD: (p) => 0.6 + p.traits.volatility / 140,
};

/** Quantos cômodos ficam abertos: um para cada três pessoas, de 2 até todos. */
function openCount(people: number): number {
  return clamp(Math.ceil(people / 3), Math.min(2, CASTLE_ROOMS.length), CASTLE_ROOMS.length);
}

/**
 * Espalha os personagens (sem o jogador) pelos cômodos deste momento. O sorteio tem semente (temporada, dia e
 * momento): a mesma pergunta dá a mesma resposta até o jogador entrar num cômodo, quando a distribuição é guardada.
 * Cada cômodo aberto tem ao menos uma pessoa; a capacidade de cada um é respeitada; aliados tendem a ficar juntos.
 */
export function placeInRooms(seed: string, day: number, phase: GamePhase, people: readonly SimPlayer[], alliances: readonly AllianceGroup[] = []): RoomPlacement {
  const rng = seededRng(`${seed}:${day}:${phase}:rooms`);
  const count = Math.max(1, Math.min(openCount(people.length), people.length));
  // No café, o salão do café está sempre aberto (é onde todos descobrem quem não voltou).
  const first = phase === GamePhase.BREAKFAST ? CASTLE_ROOMS.filter((r) => r.id === 'BREAKFAST_ROOM') : [];
  const rest = shuffle(rng, CASTLE_ROOMS.filter((r) => !first.includes(r)));
  const open = [...first, ...rest].slice(0, count);
  const where: Record<string, RoomId> = {};
  const load = new Map<RoomId, number>(open.map((r) => [r.id, 0]));
  const put = (p: SimPlayer, room: CastleRoom) => {
    where[p.id] = room.id;
    load.set(room.id, (load.get(room.id) ?? 0) + 1);
  };
  const fits = (room: CastleRoom) => (load.get(room.id) ?? 0) < room.capacity;

  const order = shuffle(rng, people);
  // Ninguém entra num cômodo vazio: o primeiro de cada cômodo é quem mais gosta dele.
  for (const room of shuffle(rng, open)) {
    const free = order.filter((p) => !where[p.id]);
    const who = weightedPick(rng, free, (p) => TASTE[room.id](p) ** 2);
    if (who) put(who, room);
  }
  for (const p of order) {
    if (where[p.id]) continue;
    const room = weightedPick(rng, open.filter(fits), (r) => TASTE[r.id](p)) ?? open[0];
    put(p, room);
  }

  // Aliados tendem a se procurar: parte da aliança vai para onde está o primeiro deles.
  const ids = new Set(people.map((p) => p.id));
  for (const group of alliances) {
    const members = group.memberIds.filter((id) => ids.has(id));
    if (members.length < 2 || !chance(rng, 0.55)) continue;
    const host = open.find((r) => r.id === where[members[0]])!;
    for (const id of members.slice(1)) {
      const from = where[id];
      if (from === host.id || !fits(host) || (load.get(from) ?? 0) <= 1) continue;
      load.set(from, (load.get(from) ?? 1) - 1);
      where[id] = host.id;
      load.set(host.id, (load.get(host.id) ?? 0) + 1);
    }
  }
  return { day, phase, open: open.map((r) => r.id), where };
}

/** Quem está num cômodo. */
export function peopleIn(placement: RoomPlacement, room: RoomId): string[] {
  return Object.entries(placement.where)
    .filter(([, r]) => r === room)
    .map(([id]) => id);
}

/**
 * A dica da porta: a voz que dá para reconhecer antes de entrar (a de quem fala mais alto,
 * isto é, quem tem mais influência no grupo).
 */
export function voiceIn(placement: RoomPlacement, room: RoomId, people: readonly SimPlayer[]): string | null {
  const inside = new Set(peopleIn(placement, room));
  const loudest = people.filter((p) => inside.has(p.id)).sort((a, b) => b.traits.influence - a.traits.influence || a.id.localeCompare(b.id))[0];
  return loudest?.id ?? null;
}
