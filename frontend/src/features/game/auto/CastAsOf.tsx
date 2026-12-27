import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { castAsOf, type AsOf } from '../../../domain/departures';
import type { SeasonHistory } from '../../../domain/models';

const CastAsOf = createContext<AsOf>((player) => player);

/** A narrativa da temporada mostra cada um como estava naquele momento (o X só depois de contada a saída). */
export function CastAsOfProvider({ history, children }: Readonly<{ history: SeasonHistory; children: ReactNode }>) {
  const asOf = useMemo(() => castAsOf(history), [history]);
  return <CastAsOf.Provider value={asOf}>{children}</CastAsOf.Provider>;
}

export function useCastAsOf(): AsOf {
  return useContext(CastAsOf);
}
