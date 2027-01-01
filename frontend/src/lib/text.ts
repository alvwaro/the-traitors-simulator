/** Sem acento e em minúsculas, para buscar: "Zoë" acha "zoe". */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** O texto tem todas as palavras buscadas, em qualquer ordem? (Sem palavra nenhuma, tudo serve.) */
export function matches(text: string, query: string): boolean {
  const where = plain(text);
  return plain(query)
    .split(/\s+/)
    .every((word) => where.includes(word));
}

const list = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

/** "Ana", "Ana e Bia", "Ana, Bia e Caio". */
export const joinNames = (names: Iterable<string>) => list.format(names);

/** "1 missão", "9 missões". */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
