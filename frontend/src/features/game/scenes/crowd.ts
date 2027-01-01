/** Quantos por fila, para as filas ficarem do mesmo tamanho (`limit`: quantos cabem numa fila só). */
export const perRow = (players: number, limit: number): number => Math.ceil(players / Math.ceil(players / limit));

/**
 * Como numa foto de turma: cada fila aparece nos vãos da fila da frente. Quem está em `index` anda meio passo para o
 * lado (1) quando, sem isso, ficaria bem atrás de alguém. A última fila, centralizada, às vezes já se intercala sozinha.
 */
export function halfStep(index: number, players: number, row: number): 0 | 1 {
  const line = Math.floor(index / row);
  const missing = row - Math.min(row, players - line * row);
  return (line - (missing % 2)) % 2 === 0 ? 0 : 1;
}
