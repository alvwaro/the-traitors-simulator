import { describe, expect, it } from 'vitest';
import { ovalPoints } from '../../../lib/oval';
import { halfStep, perRow } from './crowd';
import { seatedInFront, seatPlans } from './seats';

const SIZES = Array.from({ length: 20 }, (_, i) => i + 3);

describe('os lugares à mesa', () => {
  it('os pontos da oval começam no topo e ficam igualmente espaçados', () => {
    const points = ovalPoints(4, 50, 50, 20, 20);
    expect(points).toHaveLength(4);
    expect(points[0]).toEqual({ x: expect.closeTo(50), y: expect.closeTo(30) });
    expect(points[2]).toEqual({ x: expect.closeTo(50, 0), y: expect.closeTo(70, 0) });
  });

  it('de 3 a 22 jogadores, ninguém senta em cima de ninguém nem no lugar de quem apresenta', () => {
    for (const players of SIZES) {
      const { wide, narrow } = seatPlans(players);
      for (const { seats, width } of [wide, narrow]) {
        expect(seats).toHaveLength(players);
        for (const [i, a] of seats.entries()) {
          expect(a.depth).toBeGreaterThanOrEqual(-0.001);
          expect(a.depth).toBeLessThanOrEqual(1.001);
          for (const b of seats.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(width);
        }
        // A cabeceira (no alto, no meio) fica livre, com a primeira e a última cadeira dos dois lados dela.
        expect(seats[0].x).toBeGreaterThan(width / 2);
        expect(seats.at(-1)!.x).toBeLessThan(-width / 2);
      }
    }
  });

  it('o jogador do usuário fica bem na frente, e a ordem em volta da mesa não muda', () => {
    const cast = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => ({ id }));
    for (const { id } of cast) {
      const seated = seatedInFront(cast, id);
      expect(seated[3].id).toBe(id);
      const at = cast.findIndex((p) => p.id === seated[0].id);
      expect(seated).toEqual([...cast.slice(at), ...cast.slice(0, at)]);
    }
    expect(seatedInFront(cast, null)).toEqual(cast);
    expect(seatedInFront(cast, 'saiu')).toEqual(cast);
  });
});

describe('os convidados em frente ao castelo', () => {
  it('as filas têm o mesmo tamanho (a última pode ter menos)', () => {
    expect(perRow(12, 12)).toBe(12);
    expect(perRow(14, 12)).toBe(7);
    expect(perRow(21, 8)).toBe(7);
    expect(perRow(22, 8)).toBe(8);
  });

  it('cada fila aparece nos vãos da fila da frente, como em foto de turma', () => {
    for (const players of SIZES) {
      for (const limit of [12, 8]) {
        const row = perRow(players, limit);
        // Onde cada fila começa, em meias larguras: a última é centralizada, e o meio passo empurra a fila inteira.
        const starts = Array.from({ length: Math.ceil(players / row) }, (_, line) => {
          const size = Math.min(row, players - line * row);
          const steps = Array.from({ length: size }, (_, i) => halfStep(line * row + i, players, row));
          expect(new Set(steps).size).toBe(1);
          return row - size + steps[0];
        });
        for (let line = 1; line < starts.length; line++) expect(Math.abs(starts[line] - starts[line - 1]) % 2).toBe(1);
      }
    }
  });
});
