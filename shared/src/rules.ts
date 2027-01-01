/** Mínimo de jogadores para iniciar (ao menos 1 traidor e 2 fiéis). */
export const MIN_PLAYERS_TO_START = 3;

/** Temporadas simuladas: quantos Traidores a mesa escolhe no primeiro dia, para este elenco (1 a cada 7, de 1 a 4). */
export function originalTraitors(players: number): number {
  return Math.max(1, Math.min(4, Math.round(players / 7), players - 1));
}

/** A final pode ser iniciada quando restam esta quantidade de jogadores ou menos. */
export const ENDGAME_MAX_ACTIVE_PLAYERS = 6;

/**
 * Temporadas simuladas, como na 3ª temporada: com esta quantidade de jogadores ou menos acabam os
 * assassinatos e o dia seguinte já é o último (café, missão final, mesa redonda final e Fogo da Verdade).
 */
export const FINAL_PLAYERS = 5;

/** Com esta quantidade de jogadores, o jogo acaba sozinho: ninguém mais escolhe entre encerrar e banir. */
export const LAST_TWO = 2;

/** Mesas com esta quantidade de jogadores ou menos banem sem revelar o papel (só no fim do jogo). */
export const HIDDEN_ROLE_TABLE = 5;

/** A Rivalidade Mortal precisa de gente fora dela para decidir: só em mesas com esta quantidade de jogadores ou mais. */
export const RIVALRY_MIN_PLAYERS = 5;

/** O poder do Vidente sai na missão de um dia com mais de FINAL_PLAYERS e até esta quantidade de jogadores. */
export const SEER_MAX_PLAYERS = 7;

/** A noite dos caixões (assassinato à vista de todos) só acontece com o castelo ainda cheio, a partir deste dia. */
export const COFFIN_MIN_PLAYERS = 9;
export const COFFIN_FIRST_DAY = 3;

/**
 * O Poder do Perdão (EUA, New Blood): a missão dos espantalhos sai uma vez, a partir deste dia,
 * num dia com PARDON_MIN_PLAYERS a PARDON_MAX_PLAYERS no castelo (antes da janela do Vidente).
 */
export const PARDON_FIRST_DAY = 4;
export const PARDON_MIN_PLAYERS = 8;
export const PARDON_MAX_PLAYERS = 12;

/** Círculo de Fogo (EUA T2): a corrente de proteção para quando sobra esta quantidade de jogadores sem tocha. */
export const FIRE_CIRCLE_VULNERABLE = 5;

/**
 * Convidado Surpresa (EUA T2): alguém novo entra na abertura de uma mesa redonda, a partir deste dia, quando
 * já saiu ao menos um quarto do elenco e o jogo ainda não chegou à reta final. `LATE_ARRIVAL_GAP`: dias entre um e outro.
 */
export const LATE_ARRIVAL_FIRST_DAY = 3;
export const LATE_ARRIVAL_CAST_LEFT = 0.75;
export const LATE_ARRIVAL_GAP = 2;
/** Quantos podem entrar numa temporada e quantos personagens cabem no banco do sorteio. */
export const MAX_LATE_ARRIVALS = 3;
export const MAX_RESERVES = 60;

/** Cômodos do castelo (modo Jogador): trocas de cômodo por momento, de 0 a este valor. */
export const MAX_ROOM_MOVES = 5;
