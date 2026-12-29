import type { HostLine, HostPersona } from '@traitors/shared';
import { SimulationEventKind } from '../enums';
import type { NarratedEvent } from './narration';

/**
 * Quem apresenta a temporada, do lado da simulação. As falas vêm do roteiro compartilhado e têm sorteio próprio
 * (a semente é a temporada): com ou sem apresentador(a), os votos, as missões e as mortes são os mesmos.
 */
export interface Presenter {
  persona: HostPersona;
  seed: string;
  /** O teto do prêmio, já formatado (null: sem teto). */
  prize: string | null;
}

/** A linha do roteiro como acontecimento da narrativa. */
export function hostEvent({ text, playerIds, isPrivate }: HostLine): NarratedEvent {
  return { kind: SimulationEventKind.HOST, tone: null, text, playerIds, ...(isPrivate && { isPrivate }) };
}
