import { createContext, useContext, type ReactNode } from 'react';
import type { HostProfile } from '../../../domain/models';

const HostContext = createContext<HostProfile | null>(null);

/** Quem apresenta a temporada que está na tela (o jogo ou a crônica). */
export function HostProvider({ host, children }: Readonly<{ host: HostProfile | null | undefined; children: ReactNode }>) {
  return <HostContext.Provider value={host ?? null}>{children}</HostContext.Provider>;
}

/** Null: ninguém apresenta (ou quem apresentava saiu, e as falas dos outros dias continuam na história). */
export function useHost(): HostProfile | null {
  return useContext(HostContext);
}

/** O nome que assina as falas. */
export const speakerName = (host: HostProfile | null): string => host?.name ?? 'Quem apresenta';
