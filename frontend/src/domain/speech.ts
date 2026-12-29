import type { ConversationPart } from './phrases';

/** Uma linha de quem apresenta: a marcação de cena e a fala (é o que vem entre aspas). */
export function splitSpeech(parts: readonly ConversationPart[]): { action: ConversationPart[]; speech: ConversationPart[] } {
  const action: ConversationPart[] = [];
  const speech: ConversationPart[] = [];
  let speaking = false;
  for (const part of parts) {
    if (part.kind === 'player') {
      (speaking ? speech : action).push(part);
      continue;
    }
    for (const [i, text] of part.text.split('"').entries()) {
      if (i > 0) speaking = !speaking;
      if (text.trim()) (speaking ? speech : action).push({ kind: 'text', text });
    }
  }
  return { action, speech };
}

/** A fala frase a frase, para cada uma entrar no seu tempo (as pausas são metade da graça). */
export function sentencesOf(speech: readonly ConversationPart[]): ConversationPart[][] {
  const sentences: ConversationPart[][] = [[]];
  for (const part of speech) {
    if (part.kind === 'player') {
      sentences.at(-1)!.push(part);
      continue;
    }
    for (const [i, text] of part.text.split(/(?<=[.!?…])\s+/).entries()) {
      if (i > 0) sentences.push([]);
      if (text) sentences.at(-1)!.push({ kind: 'text', text });
    }
  }
  return sentences.filter((s) => s.length > 0);
}
