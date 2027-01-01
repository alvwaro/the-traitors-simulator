import { describe, expect, it } from 'vitest';
import { finalistSpots, ringOfFire } from './circle';

describe('a roda em volta do fogo', () => {
  it('os finalistas ficam lado a lado, atrás da fogueira, sem encostar uns nos outros', () => {
    for (let people = 1; people <= 12; people++) {
      for (const { spots, width } of Object.values(finalistSpots(people))) {
        expect(spots).toHaveLength(people);
        for (const [i, { x, y }] of spots.entries()) {
          expect(x).toBeCloseTo(-spots[people - 1 - i].x);
          expect(y).toBeGreaterThan(40);
          expect(y).toBeLessThan(77);
          if (i) expect(x - spots[i - 1].x).toBeGreaterThan(width);
        }
      }
    }
  });

  it('o fogo corre pelos dois lados do círculo e se encontra na frente', () => {
    const ring = ringOfFire(34);
    expect(ring).toHaveLength(34);
    expect(ring[0]).toMatchObject({ x: 0, y: -1, depth: 0, along: 0 });
    expect(ring[17]).toMatchObject({ y: 1, depth: 1, along: 1 });
    for (let i = 1; i < 17; i++) {
      expect(ring[i].along).toBeCloseTo(ring[34 - i].along);
      expect(ring[i].along).toBeGreaterThan(ring[i - 1].along);
    }
  });
});
