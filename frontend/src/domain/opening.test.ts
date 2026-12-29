import { describe, expect, it } from 'vitest';
import type { SimulationEventKind } from './enums';
import type { Player, SimulationEventRecord } from './models';
import { introLength, openingLength } from './opening';
import type { ConversationPart } from './phrases';
import { sentencesOf, splitSpeech } from './speech';

const story = (...kinds: SimulationEventKind[]) => kinds.map((kind) => ({ kind }) as SimulationEventRecord);

describe('as cenas de quem apresenta', () => {
  it('a abertura vai do começo do momento até a última fala, só na chegada e na escolha dos Traidores', () => {
    const arrival = story('NARRATION', 'HOST', 'HOST', 'NARRATION', 'DIALOGUE');
    expect(openingLength(arrival, 'ARRIVAL')).toBe(3);
    // Os toques no ombro no meio das falas fazem parte da cena; a apresentação dos Traidores na torre, não.
    expect(openingLength(story('HOST', 'SECRET', 'HOST', 'SECRET'), 'TRAITOR_SELECTION')).toBe(3);
    expect(openingLength(arrival, 'BREAKFAST')).toBe(0);
    expect(openingLength(arrival, null)).toBe(0);
    expect(openingLength(story('NARRATION', 'DIALOGUE'), 'ARRIVAL')).toBe(0);
  });

  it('a introdução são as falas antes de qualquer outra coisa acontecer', () => {
    expect(introLength(story('HOST', 'HOST', 'NARRATION', 'HOST'))).toBe(2);
    expect(introLength(story('NARRATION', 'HOST'))).toBe(0);
    expect(introLength(story('HOST'))).toBe(1);
    expect(introLength([])).toBe(0);
  });
});

describe('uma linha do roteiro', () => {
  const ana = { kind: 'player', player: { name: 'Ana' } as Player } satisfies ConversationPart;
  const text = (value: string): ConversationPart => ({ kind: 'text', text: value });
  const plain = (parts: readonly ConversationPart[]) => parts.map((p) => (p.kind === 'text' ? p.text : `[${p.player.name}]`)).join('');

  it('separa a marcação de cena da fala, com os nomes no lugar certo', () => {
    const { action, speech } = splitSpeech([text('Para diante de '), ana, text('. "Que rosto honesto, '), ana, text('. Vamos ver."')]);
    expect(plain(action)).toBe('Para diante de [Ana]. ');
    expect(plain(speech)).toBe('Que rosto honesto, [Ana]. Vamos ver.');
    expect(splitSpeech([text('Passos. Lentos de propósito.')])).toEqual({ action: [text('Passos. Lentos de propósito.')], speech: [] });
    expect(splitSpeech([text('"Boa noite."')])).toEqual({ action: [], speech: [text('Boa noite.')] });
  });

  it('divide a fala em frases, para cada uma entrar no seu tempo', () => {
    const sentences = sentencesOf([text('Olá. Vocês chegaram, '), ana, text('! Eu estava quase... me preocupando. Quase.')]);
    expect(sentences.map(plain)).toEqual(['Olá.', 'Vocês chegaram, [Ana]!', 'Eu estava quase...', 'me preocupando.', 'Quase.']);
    expect(sentencesOf([])).toEqual([]);
  });
});
