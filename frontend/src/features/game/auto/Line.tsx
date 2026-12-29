import { Fragment } from 'react';
import type { ConversationPart } from '../../../domain/phrases';

/** Uma frase da narrativa, com os nomes em destaque. */
export function Line({ parts }: Readonly<{ parts: readonly ConversationPart[] }>) {
  return parts.map((part, i) => (part.kind === 'text' ? <Fragment key={i}>{part.text}</Fragment> : <strong key={i}>{part.player.name}</strong>));
}
