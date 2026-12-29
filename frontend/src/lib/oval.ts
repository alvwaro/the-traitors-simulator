/** `count` pontos igualmente espaçados pelo contorno da oval, começando no topo. */
export function ovalPoints(count: number, cx: number, cy: number, rx: number, ry: number): { x: number; y: number }[] {
  const STEPS = 720;
  const at = (k: number) => {
    const t = -Math.PI / 2 + (2 * Math.PI * k) / STEPS;
    return { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) };
  };
  const lengths = [0];
  for (let k = 1; k <= STEPS; k++) {
    const a = at(k - 1);
    const b = at(k);
    lengths.push(lengths[k - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const perimeter = lengths[STEPS];
  let k = 0;
  return Array.from({ length: count }, (_, i) => {
    const target = (perimeter * i) / count;
    while (lengths[k + 1] < target) k++;
    return at(k);
  });
}
