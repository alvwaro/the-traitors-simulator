/** Os tempos que a imagem e a legenda de uma cena dividem, em segundos: quem aparece na tela aparece também no texto. */

/** No café: quando a primeira pessoa surge à porta, e quanto falta para a seguinte. */
export const FIRST_GUEST = 0.7;
export const NEXT_GUEST = 0.8;
/** A porta não abre mais. Só depois a cadeira vazia ganha um nome. */
export const MISSING = 2.4;
/** Em volta do fogo: o silêncio antes de cada papel. */
export const HUSH = 1.8;
/**
 * Na votação: a mesa se cala; quem vota se levanta e espera um instante; a lousa vira e, só com o nome à vista, a legenda
 * e o placar mudam; depois há tempo de ler até o voto seguinte. Os movimentos estão em Votes.module.css.
 */
export const BEFORE_VOTES = 2;
export const BEFORE_NAME = 0.9;
export const TURNING = 0.3;
export const AFTER_NAME = 0.8;
/** No banimento, quanto dura cada momento antes do seguinte: o nome, as últimas palavras, o suspense e o papel. */
export const CALLED = 2;
export const LAST_WORDS = 3.6;
export const SUSPENSE = 2.2;
export const TRUTH = 2.4;
