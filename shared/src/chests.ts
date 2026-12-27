import type { Rng } from './random';

/**
 * Baús do Acaso: o desempate quando o empate persiste na revotação. Há um baú para cada empatado;
 * todos guardam um escudo, menos um, que está vazio. Quem abre o vazio é banido(a) na hora.
 * O escudo vale só para esse desempate: não protege de assassinato nem de banimentos futuros.
 */
export interface ChestColor {
  /** Nome da cor, como aparece nas falas ("o baú azul"). */
  name: string;
  hex: string;
}

/**
 * As cores dos baús, nesta ordem (o primeiro baú é o cinza-azulado, o segundo o vinho...):
 * tons escuros e sofisticados, que não se confundem com o fundo vermelho-escuro das artes.
 */
export const CHEST_COLORS: readonly ChestColor[] = Object.freeze([
  { name: 'cinza-azulado', hex: '#8da2b4' },
  { name: 'vinho', hex: '#6e1f35' },
  { name: 'dourado', hex: '#a87b2c' },
  { name: 'esmeralda', hex: '#1d5e48' },
  { name: 'ametista', hex: '#4e3478' },
  { name: 'grafite', hex: '#474d57' },
]);

/** Mais de seis empatados: outras cores, bem diferentes das primeiras e entre si. */
const MORE_CHEST_COLORS: readonly ChestColor[] = [
  { name: 'azul-noite', hex: '#24406e' },
  { name: 'cobre', hex: '#8c4a26' },
  { name: 'marfim', hex: '#d9cdb4' },
  { name: 'turquesa', hex: '#2a8c8a' },
  { name: 'lavanda', hex: '#8d7fb0' },
  { name: 'oliva', hex: '#6b6a2a' },
];

/** Ângulo de ouro: cada matiz novo cai longe dos anteriores. */
const GOLDEN_ANGLE = 137.508;

/** Cor do baú de número `chest` (0 = o primeiro). Passando das cores com nome, o baú é numerado. */
export function chestColor(chest: number): ChestColor {
  const named = [...CHEST_COLORS, ...MORE_CHEST_COLORS];
  if (chest < named.length) return named[chest];
  const hue = Math.round((chest * GOLDEN_ANGLE) % 360);
  const lightness = chest % 2 ? 30 : 44;
  return { name: `nº ${chest + 1}`, hex: hslToHex(hue, 45, lightness) };
}

function hslToHex(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const value = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** Um baú aberto: o número (a cor), quem ficou com ele e se estava vazio (os outros guardam um escudo). */
export interface ChestLike {
  chest: number;
  playerId: string;
  empty: boolean;
}

/**
 * Abre os baús: `playerIds[i]` ficou com o baú i (na ordem das cores). Exatamente um está vazio,
 * sorteado com a mesma chance para todos: nem a cor nem a ordem mudam a sorte.
 */
export function openChests(rng: Rng, playerIds: readonly string[]): ChestLike[] {
  const empty = Math.floor(rng() * playerIds.length);
  return playerIds.map((playerId, chest) => ({ chest, playerId, empty: chest === empty }));
}

/**
 * O que está errado num resultado dos baús para este empate (null = pode registrar):
 * um baú para cada empatado, cada um com um dono só, numerados na ordem das cores e exatamente um vazio.
 */
export function chestProblem(chests: readonly ChestLike[], tiedIds: readonly string[]): string | null {
  if (chests.length !== tiedIds.length) return `São ${tiedIds.length} empatados: precisa de um baú para cada um`;
  const owners = new Set(chests.map((c) => c.playerId));
  if (owners.size !== chests.length || tiedIds.some((id) => !owners.has(id))) return 'Cada empatado fica com um baú, e só os empatados';
  if (chests.some((c) => !Number.isInteger(c.chest) || c.chest < 0 || c.chest >= chests.length)) {
    return `Os baús seguem a ordem das cores, do 1º ao ${chests.length}º`;
  }
  if (new Set(chests.map((c) => c.chest)).size !== chests.length) return 'Cada baú aceita um único jogador';
  if (chests.filter((c) => c.empty).length !== 1) return 'Exatamente um baú fica vazio';
  return null;
}
