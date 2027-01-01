import { describe, expect, it } from 'vitest';
import type { Player } from './models';
import type { ConversationPart } from './phrases';
import { sentencesOf, splitSpeech } from './speech';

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
