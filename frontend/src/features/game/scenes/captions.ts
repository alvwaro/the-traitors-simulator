import { roleTold } from '@traitors/shared';
import type { HostPersona, PlayerRole } from '../../../domain/enums';
import type { RenderedEvent } from '../../../domain/events';
import type { ConversationPart } from '../../../domain/phrases';
import { arrivalsIn, type SceneKind } from '../../../domain/scenes';
import { sentencesOf, splitSpeech } from '../../../domain/speech';
import { FIRST_GUEST, HUSH, MISSING, NEXT_GUEST } from './timing';

/** Um trecho da legenda e quando ele entra, em segundos. */
export interface Cue {
  parts: ConversationPart[];
  at: number;
}

/** A legenda de uma linha: a narração e, maior, o que se diz em voz alta. */
export interface Caption {
  action: Cue[];
  speech: Cue[];
  /** O papel que a linha revela: a palavra vem na cor dele. */
  role?: PlayerRole;
  /** A última palavra fica sozinha, mas ninguém a disse: sem aspas. */
  unquoted?: boolean;
}

/** O silêncio entre uma frase e outra, em segundos: o humor seco vive das pausas. */
export const PAUSE: Record<HostPersona, number> = { THEATRICAL: 0.3, DEADPAN: 0.7 };
/** Tempo por letra: as frases entram um pouco antes de a leitura chegar nelas. */
const PER_LETTER = 0.02;
/** O respiro depois que o último do grupo entrou ("Alívio no salão. Mais alguém vem?"). */
const RELIEF = 1.1;

const lettersOf = (parts: readonly ConversationPart[]) => parts.reduce((n, p) => n + (p.kind === 'text' ? p.text : p.player.name).length, 0);

/** As frases de um trecho, com o espaço que as separa. */
const spaced = (parts: readonly ConversationPart[]): ConversationPart[][] => sentencesOf(parts).map((sentence, i) => (i ? [{ kind: 'text', text: ' ' }, ...sentence] : sentence));

/** Cada frase no seu tempo, contando o que vem antes. */
function timed(parts: readonly ConversationPart[], start: number, pause: number): Cue[] {
  let at = start;
  return spaced(parts).map((sentence) => {
    const cue = { parts: sentence, at };
    at += lettersOf(sentence) * PER_LETTER + pause;
    return cue;
  });
}

/** A marcação de cena e, frase a frase, a fala de quem apresenta. */
function spoken(parts: readonly ConversationPart[], pause: number): Caption {
  const { action, speech } = splitSpeech(parts);
  return {
    action: action.length ? [{ parts: action, at: 0 }] : [],
    speech: timed(speech, action.length ? lettersOf(action) * PER_LETTER + pause : 0, pause),
  };
}

/** Quem chega: cada nome aparece quando a pessoa surge à porta. */
function arriving(parts: readonly ConversationPart[]): Cue[] {
  const cues: Cue[] = [];
  let guests = 0;
  let text: ConversationPart[] = [];
  for (const part of parts) {
    if (part.kind === 'text') {
      text.push(part);
      continue;
    }
    // "Os primeiros a descer:" vem antes de a porta se abrir; as vírgulas, com o nome seguinte.
    if (!guests && text.length) cues.push({ parts: text, at: 0 });
    cues.push({ parts: guests ? [...text, part] : [part], at: FIRST_GUEST + guests * NEXT_GUEST });
    text = [];
    guests++;
  }
  const last = cues.at(-1)!;
  const [closing = [], ...after] = spaced(text);
  last.parts.push(...closing);
  return [...cues, ...after.map((sentence, i) => ({ parts: sentence, at: last.at + (i + 1) * RELIEF }))];
}

/** O papel de alguém: o nome primeiro, um silêncio e só então a palavra. */
function unmasking(parts: readonly ConversationPart[], role: PlayerRole): Caption {
  const { action, speech } = splitSpeech(parts);
  if (speech.length) return { action: [{ parts: action, at: 0 }], speech: [{ parts: speech, at: HUSH }], role };
  const ending = action.at(-1)!;
  const [before, word] = ending.kind === 'text' ? ending.text.split(/ (?=\S+$)/) : ['', ''];
  return { action: [{ parts: [...action.slice(0, -1), { kind: 'text', text: before }], at: 0 }], speech: [{ parts: [{ kind: 'text', text: word }], at: HUSH }], role, unquoted: true };
}

/** A legenda de uma linha da cena, no ritmo da imagem. */
export function captionOf(kind: SceneKind, { event, parts }: RenderedEvent, persona: HostPersona = 'THEATRICAL'): Caption {
  const pause = PAUSE[persona];
  if (event.kind === 'HOST' || kind === 'ARRIVAL' || kind === 'SELECTION') return spoken(parts, pause);
  const unmasked = roleTold(event.text);
  if (unmasked) return unmasking(parts, unmasked.role);
  if (kind === 'BREAKFAST' && arrivalsIn(event).length) return { action: arriving(parts), speech: [] };
  if (event.kind === 'MURDER') return { action: spaced(parts).map((sentence, i) => ({ parts: sentence, at: i ? MISSING : 0 })), speech: [] };
  return { action: timed(parts, 0, pause), speech: [] };
}
