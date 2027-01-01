/** A roda de gente atrás da fogueira em um dos quadros. Medidas em % da altura dele, a partir do meio. */
interface Arc {
  rx: number;
  ry: number;
  /** A altura do fogo, o centro do círculo. */
  middle: number;
  /** A largura que a roda pode ocupar e a maior distância entre duas pessoas. */
  width: number;
  apart: number;
}

const WIDE: Arc = { rx: 96, ry: 31, middle: 77, width: 150, apart: 58 };
const NARROW: Arc = { rx: 52, ry: 25, middle: 76, width: 80, apart: 36 };

export interface Spot {
  x: number;
  y: number;
}

/** Os finalistas: lado a lado, com quem está nas pontas mais perto de quem vê. */
function arcFor({ rx, ry, middle, width, apart }: Arc, people: number): { spots: Spot[]; width: number } {
  const gap = Math.min(apart, width / Math.max(1, people - 1));
  return {
    spots: Array.from({ length: people }, (_, i) => {
      const x = (i - (people - 1) / 2) * gap;
      return { x, y: middle - ry * Math.sqrt(1 - (x / rx) ** 2) };
    }),
    width: Math.min(18, gap * 0.74),
  };
}

export const finalistSpots = (people: number) => ({ wide: arcFor(WIDE, people), narrow: arcFor(NARROW, people) });

export interface RingFlame extends Spot {
  /** 0 no fundo, 1 na frente. */
  depth: number;
  /** 0 atrás de todos, 1 na frente: o fogo corre pelos dois lados do círculo e se encontra diante de quem vê. */
  along: number;
}

/** As chamas do círculo no chão, na ordem em que alguém as acenderia. Posições em % dos raios. */
export const ringOfFire = (flames: number): RingFlame[] =>
  Array.from({ length: flames }, (_, i) => {
    const turn = i / flames;
    const angle = turn * 2 * Math.PI;
    return { x: Math.sin(angle), y: -Math.cos(angle), depth: (1 - Math.cos(angle)) / 2, along: 1 - Math.abs(1 - 2 * turn) };
  });
