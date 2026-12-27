import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { DayMoment } from '../../../domain/models';
import { FREE_MOMENTS, manualMoment, momentOf } from '../../../domain/moments';
import { useGame, type GameContextValue } from './GameContext';

interface CurrentMoment {
  moment: DayMoment | null;
  /** Temporada manual: um momento livre (as conversas; o registro da fase vem no próximo). */
  manualFree: boolean;
  /** Temporada manual: segue para a segunda parte da fase. */
  moveOn: () => void;
}

const MomentContext = createContext<CurrentMoment>({ moment: null, manualFree: false, moveOn: () => undefined });

/** Na manual, o que esta fase registra já foi registrado? Então a tela já é a da segunda parte. */
function recorded({ state, today }: GameContextValue): boolean {
  switch (state.phase) {
    case 'MISSION':
      return !!today?.missions.length;
    case 'ROUND_TABLE':
      return !!today?.roundTables.length;
    case 'TRAITORS_MEETING':
      return !!today?.traitorsMeeting;
    default:
      return false;
  }
}

function read(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

/** O momento do dia na tela. Nas simuladas quem sabe é a API; na manual, ele fica guardado na aba. */
export function MomentProvider({ children }: Readonly<{ children: ReactNode }>) {
  const game = useGame();
  const { state, seasonId } = game;
  const key = `momento:${seasonId}:${state.day}:${state.phase}`;
  const [moved, setMoved] = useState<string | null>(null);
  const second = moved === key || read(key) || recorded(game);

  const moveOn = useCallback(() => {
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // Sem armazenamento: vale só enquanto a página estiver aberta.
    }
    setMoved(key);
  }, [key]);

  const value = useMemo<CurrentMoment>(() => {
    const manual = manualMoment(state, second);
    return { moment: manual ?? momentOf(state), manualFree: !!manual && FREE_MOMENTS.includes(manual.key), moveOn };
  }, [state, second, moveOn]);
  return <MomentContext.Provider value={value}>{children}</MomentContext.Provider>;
}

export function useMoment(): CurrentMoment {
  return useContext(MomentContext);
}
