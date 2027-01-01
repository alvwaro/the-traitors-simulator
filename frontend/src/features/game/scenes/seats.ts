import type { CSSProperties } from 'react';
import { ovalPoints } from '../../../lib/oval';

/** A oval das cadeiras: a mesa vista da ponta, em perspectiva. Medidas em % da altura do quadro, a partir do meio dele. */
interface Ring {
  /** A altura do centro da mesa. */
  middle: number;
  rx: number;
  ry: number;
  /** O maior retrato. */
  max: number;
}

const WIDE: Ring = { middle: 56, rx: 88, ry: 26, max: 16 };
/** No celular o quadro é quadrado, e a mesa é vista mais de cima. */
const NARROW: Ring = { middle: 57, rx: 40.5, ry: 28, max: 14 };

export interface Seat {
  /** Do meio do quadro (x) e do alto dele (y), em % da altura. */
  x: number;
  y: number;
  /** 0 no fundo da sala, 1 na frente. */
  depth: number;
}

export interface SeatPlan {
  seats: Seat[];
  /** A largura dos retratos, em % da altura do quadro. */
  width: number;
}

function planFor({ middle, rx, ry, max }: Ring, players: number): SeatPlan {
  // A primeira posição (no alto, à cabeceira) é de quem apresenta.
  const points = ovalPoints(players + 1, 0, middle, rx, ry);
  const apart = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  return {
    seats: points.slice(1).map(({ x, y }) => ({ x, y, depth: (y - middle + ry) / (2 * ry) })),
    width: Math.min(max, apart * 0.74),
  };
}

/** Onde cada um se senta, no quadro largo e no do celular. */
export const seatPlans = (players: number): { wide: SeatPlan; narrow: SeatPlan } => ({ wide: planFor(WIDE, players), narrow: planFor(NARROW, players) });

/** O lugar de cada um como variáveis de CSS, nos dois quadros; quem está no fundo aparece menor e atrás da mesa. */
export function seatStyles(players: number): CSSProperties[] {
  const { wide, narrow } = seatPlans(players);
  const scale = (depth: number) => 0.84 + depth * 0.3;
  return wide.seats.map((seat, i) => {
    const small = narrow.seats[i];
    return {
      '--i': i,
      '--x': seat.x,
      '--y': seat.y,
      '--s': scale(seat.depth),
      '--ww': wide.width,
      '--nx': small.x,
      '--ny': small.y,
      '--ns': scale(small.depth),
      '--nw': narrow.width,
      zIndex: seat.depth < 0.42 ? 1 : 10 + Math.round(seat.depth * 10),
    } as CSSProperties;
  });
}

/** O jogador do usuário fica bem na frente da imagem; os outros, na ordem, em volta. */
export function seatedInFront<T extends { id: string }>(players: readonly T[], id: string | null | undefined): T[] {
  const at = players.findIndex((p) => p.id === id);
  if (at < 0) return [...players];
  const front = Math.floor((players.length - 1) / 2);
  const shift = (at - front + players.length) % players.length;
  return [...players.slice(shift), ...players.slice(0, shift)];
}
