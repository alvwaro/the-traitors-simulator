import { useCallback, useEffect, useState } from 'react';
import { useMediaQuery } from './useMediaQuery';

export interface Sequence {
  /** O passo de agora: de 0 até `waits.length`, que é o fim. */
  step: number;
  ended: boolean;
  /** Vai direto para o fim. */
  skip: () => void;
}

/**
 * Uma cena que anda sozinha: fica em cada passo o tempo dele, em segundos, e para no último.
 * Com movimento reduzido, já começa no fim. `running`: a cena espera a sua hora (ex.: aparecer na tela).
 */
export function useSequence(waits: readonly number[], running = true): Sequence {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [reached, setReached] = useState(0);
  const end = waits.length;
  const step = reduced ? end : Math.min(reached, end);
  const wait = waits[step];

  useEffect(() => {
    if (!running || wait === undefined) return undefined;
    const timer = setTimeout(() => setReached(step + 1), wait * 1000);
    return () => clearTimeout(timer);
  }, [running, step, wait]);

  const skip = useCallback(() => setReached(end), [end]);
  return { step, ended: step === end, skip };
}
