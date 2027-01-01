/** O salão do café em um dos quadros. Medidas em % da altura do quadro. */
interface Room {
  /** A largura que as filas podem ocupar e a maior distância entre duas cadeiras. */
  width: number;
  apart: number;
  /** Até quantas pessoas cabem em uma, em duas... filas. */
  rows: readonly number[];
  /** A altura de quem está sentado. */
  seated: number;
}

const WIDE: Room = { width: 216, apart: 18.5, rows: [12], seated: 55.5 };
/** No celular o quadro é quadrado: menos gente por fila, e mais filas. */
const NARROW: Room = { width: 96, apart: 15.5, rows: [7, 15], seated: 60 };

export interface Place {
  /** Do meio do quadro (x) e do alto dele (y), em % da altura. */
  x: number;
  y: number;
  /** 0: sentado à mesa; daí em diante, de pé atrás. */
  row: number;
}

export interface Hall {
  /** Na ordem em que são ocupados: das pontas para o meio. O último é sempre a cadeira do centro. */
  places: Place[];
  /** A largura dos retratos e a da mesa, em % da altura do quadro. */
  width: number;
  table: number;
}

/** A proporção dos retratos (largura sobre altura) e quanto de cada um aparece por cima da fila da frente. */
const PORTRAIT = 0.7;
const SHOWING = 0.56;

/** Uma fila só: a cadeira do centro fica no centro mesmo com um número par de pessoas. */
function oneRow(people: number): { xs: number[]; span: number } {
  const left = Math.ceil((people - 1) / 2);
  const right = people - 1 - left;
  const side = (count: number, sign: number) => Array.from({ length: count }, (_, i) => (sign * left * (i + 1)) / count);
  return { xs: [0, ...side(left, -1), ...side(right, 1)], span: 2 * left + 1 };
}

/** Quantos cabem em `rows` filas com `half` cadeiras de cada lado do centro: as de trás aparecem nos vãos da frente. */
const capacity = (half: number, rows: number): number => Array.from({ length: rows }, (_, r) => 2 * half + 1 + (r % 2)).reduce((a, b) => a + b, 0);

/** Os `count` lugares mais perto do centro de uma fila de pé (as ímpares ficam meio passo para o lado). */
function standing(row: number, count: number): number[] {
  const first = row % 2 ? 0.5 : 0;
  return Array.from({ length: count + 1 }, (_, i) => first + i)
    .flatMap((x) => (x ? [-x, x] : [0]))
    .slice(0, count);
}

function planFor(room: Room, people: number): Hall {
  const rows = room.rows.filter((most) => people > most).length + 1;
  const places: { x: number; row: number }[] = [];
  let span: number;
  if (rows === 1) {
    const row = oneRow(people);
    span = row.span;
    places.push(...row.xs.map((x) => ({ x, row: 0 })));
  } else {
    let half = 1;
    while (capacity(half, rows) < people) half++;
    span = 2 * half + 2;
    for (let x = -half; x <= half; x++) places.push({ x, row: 0 });
    for (let row = 1; row < rows; row++) {
      const count = Math.ceil((people - places.length) / (rows - row));
      places.push(...standing(row, count).map((x) => ({ x, row })));
    }
  }
  const apart = Math.min(room.apart, room.width / span);
  const width = apart * 0.78;
  const lift = (width / PORTRAIT) * SHOWING;
  return {
    places: places
      .toSorted((a, b) => Math.abs(b.x) - Math.abs(a.x) || b.row - a.row || a.x - b.x)
      .map(({ x, row }) => ({ x: x * apart, y: room.seated - row * lift, row })),
    width,
    table: span * apart + 8,
  };
}

/** Os lugares no quadro largo e no do celular. */
export const hallPlans = (people: number): { wide: Hall; narrow: Hall } => ({ wide: planFor(WIDE, people), narrow: planFor(NARROW, people) });
