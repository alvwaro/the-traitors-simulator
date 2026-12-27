import { chestColor, type ChestLike } from '@traitors/shared';

// Baús do Acaso: as cores, o sorteio e a conferência são os mesmos do backend (kernel compartilhado).
export { CHEST_COLORS, chestColor, chestProblem, openChests, type ChestColor, type ChestLike } from '@traitors/shared';

/** "Baú cinza-azulado", "Baú vinho"... (passando das cores com nome, "Baú nº 13"). */
export function chestLabel(chest: number): string {
  return `Baú ${chestColor(chest).name}`;
}

/** Quem abriu o baú vazio: o banido da mesa. */
export function emptyChestOwner(chests: readonly ChestLike[]): string | undefined {
  return chests.find((c) => c.empty)?.playerId;
}
