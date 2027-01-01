import { describe, expect, it } from 'vitest';
import { hallPlans } from './hall';

const SIZES = Array.from({ length: 40 }, (_, i) => i + 1);
/** A metade da largura de cada quadro, em % da altura dele. */
const HALF = { wide: 116, narrow: 50 };

describe('os lugares no salão do café', () => {
  it('todos têm lugar, e o último a ser ocupado é sempre a cadeira do centro', () => {
    for (const people of SIZES) {
      for (const { places } of Object.values(hallPlans(people))) {
        expect(places).toHaveLength(people);
        expect(places.at(-1)).toMatchObject({ x: 0, row: 0 });
        expect(places.filter((p) => p.x === 0 && p.row === 0)).toHaveLength(1);
      }
    }
  });

  it('os lugares se enchem das pontas para o meio', () => {
    for (const people of SIZES) {
      for (const { places } of Object.values(hallPlans(people))) {
        const away = places.map((p) => Math.abs(p.x));
        expect(away).toEqual(away.toSorted((a, b) => b - a));
      }
    }
  });

  it('ninguém fica em cima de ninguém nem fora do quadro', () => {
    for (const people of SIZES) {
      for (const [frame, { places, width }] of Object.entries(hallPlans(people))) {
        for (const [i, a] of places.entries()) {
          expect(Math.abs(a.x) + width / 2).toBeLessThanOrEqual(HALF[frame as keyof typeof HALF]);
          expect(a.y).toBeGreaterThan(10);
          for (const b of places.slice(i + 1)) if (a.row === b.row) expect(Math.abs(a.x - b.x)).toBeGreaterThan(width);
        }
      }
    }
  });

  it('com muita gente, parte do elenco fica de pé atrás da mesa (e no celular, mais cedo)', () => {
    const rows = (people: number, frame: 'wide' | 'narrow') => new Set(hallPlans(people)[frame].places.map((p) => p.row)).size;
    expect([rows(9, 'wide'), rows(22, 'wide')]).toEqual([1, 2]);
    expect([rows(6, 'narrow'), rows(9, 'narrow'), rows(22, 'narrow')]).toEqual([1, 2, 3]);
    const { places } = hallPlans(22).wide;
    const height = (row: number) => places.find((p) => p.row === row)!.y;
    expect(height(1)).toBeLessThan(height(0));
  });
});
