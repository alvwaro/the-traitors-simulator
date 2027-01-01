/**
 * Rivalidade Mortal: um embate toma conta da mesa redonda e os votos da noite ficam entre dois nomes. No modo Jogador,
 * antes do voto, o usuário escolhe o que dizer. O servidor confere e a tela monta os botões a partir daqui.
 *
 * DECLARE: afirma em quem vai votar (e fica preso à palavra); DEFEND: defende um dos nomes, ou a si mesmo(a);
 * PRESSURE: vira a mesa contra um dos nomes; SWAP: tenta tirar um nome e pôr outro no lugar;
 * CALM: tenta acabar com o embate (e os votos voltam a ser livres); SILENCE: não diz mais nada e vai para o voto.
 */
export const RIVALRY_MOVES = ['DECLARE', 'DEFEND', 'PRESSURE', 'SWAP', 'CALM', 'SILENCE'] as const;
export type RivalryMove = (typeof RIVALRY_MOVES)[number];

/** Quantas falas o jogador tem em cada embate (cada uma só vale uma vez por mesa). */
export const RIVALRY_PLAYS = 2;

/** Quantas falas ainda restam, pelas que já foram usadas (o silêncio encerra o embate). */
export function rivalryPlaysLeft(used: readonly RivalryMove[]): number {
  return used.includes('SILENCE') ? 0 : Math.max(0, RIVALRY_PLAYS - used.length);
}

/** Em qual dos dois nomes cada fala pode mirar (vazio: a fala é para a mesa inteira). */
export function rivalryTargets(move: RivalryMove, ids: readonly string[], meId: string): string[] {
  switch (move) {
    case 'DECLARE':
    case 'PRESSURE':
      return ids.filter((id) => id !== meId);
    case 'DEFEND':
      // Quem é um dos dois só tem a si mesmo(a) para defender: defender o outro seria pedir o próprio banimento.
      return ids.includes(meId) ? [meId] : [...ids];
    case 'SWAP':
      return [...ids];
    default:
      return [];
  }
}
