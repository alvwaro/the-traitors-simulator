import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isTalk, momentEventsOf } from '../../../domain/events';
import { momentOf } from '../../../domain/moments';
import type { PlayerView, SimulationEventRecord } from '../../../domain/models';
import { introLength, openingLength } from '../../../domain/opening';
import { useGame } from '../context/GameContext';
import { useMoment } from '../context/MomentContext';

/** O passo a passo de um momento: no modo drama, a história inteira; sem ele, só as cenas de quem apresenta. */
export interface Drama {
  /** Quantos acontecimentos da história já apareceram. */
  shown: number;
  /** Onde o passo a passo está, e quantos passos são. */
  step: number;
  total: number;
  /** Tudo já apareceu: o resto da tela (resultado, escolhas, avançar) pode aparecer. */
  done: boolean;
  next: () => void;
  all: () => void;
  /** A cena de abertura (a chegada ou a escolha dos Traidores), até onde já foi contada. */
  opening: { told: SimulationEventRecord[]; ended: boolean } | null;
}

/** Os números do cabeçalho. */
export interface Scoreboard {
  prizePot: number;
  active: number;
  eliminated: number;
}

const DramaContext = createContext<Drama | null>(null);

/** O progresso fica salvo na aba: recarregar a página não repete o que já foi visto. */
function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Sem armazenamento (aba privada, bloqueio): o progresso segue só na memória.
  }
}

function readSeen(key: string): number {
  return Number(read(key)) || 0;
}

/** O que já está à vista ao abrir o momento: a fala que o apresenta vem junto do primeiro acontecimento. */
const firstStep = (story: readonly SimulationEventRecord[]): number => Math.min(story.length, introLength(story) + 1);

/**
 * Modo drama (temporada jogável com a opção ligada): os acontecimentos de cada momento aparecem um de cada vez,
 * e o jogador avança quando terminar de ler. O primeiro já aparece; as suas conversas aparecem na hora.
 * Com apresentador(a), a chegada e a escolha dos Traidores são sempre contadas assim, em qualquer temporada.
 */
export function DramaProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { seasonId, state, today } = useGame();
  const phase = state.phase;
  const { manualFree } = useMoment();
  // Cada momento conta só a própria história (e guarda o próprio progresso).
  const moment = momentOf(state);
  const since = moment?.since ?? 0;
  // Na temporada manual, os momentos livres são só as conversas (a cena ficou na primeira parte da fase).
  const story = useMemo(() => (phase && !manualFree ? momentEventsOf(today, phase, since).filter((e) => !isTalk(e)) : []), [today, phase, since, manualFree]);
  const scene = openingLength(story, phase);
  const full = state.season.mode === 'PLAYER' && !!state.season.drama && !!phase && phase !== 'FINALE';
  const total = full ? story.length : scene;
  const key = `drama:${seasonId}:${state.day}:${phase}${moment ? `:${moment.key}` : ''}`;
  const [progress, setProgress] = useState(() => ({ key, seen: readSeen(key) }));
  // Outro momento: retoma o que já foi visto nele (sem piscar o progresso do anterior).
  const seen = progress.key === key ? progress.seen : readSeen(key);

  const go = useCallback(
    (n: number) => {
      setProgress({ key, seen: n });
      write(key, String(n));
    },
    [key],
  );

  const drama = useMemo<Drama | null>(() => {
    if (!full && !scene) return null;
    const step = Math.min(total, Math.max(seen, scene ? 1 : firstStep(story)));
    const done = step >= total;
    return {
      shown: done ? story.length : step,
      step,
      total,
      done,
      next: () => go(step + 1),
      all: () => go(total),
      opening: scene ? { told: story.slice(0, Math.min(step, scene)), ended: step >= scene } : null,
    };
  }, [full, scene, story, seen, total, go]);

  return <DramaContext.Provider value={drama}>{children}</DramaContext.Provider>;
}

/** O drama do momento atual, ou null quando a temporada mostra tudo de uma vez. */
export function useDrama(): Drama | null {
  return useContext(DramaContext);
}

/** A história ainda está sendo contada: resultados, escolhas e o avançar esperam. */
export function useTelling(): boolean {
  const drama = useDrama();
  return !!drama && !drama.done;
}

/** Os acontecimentos até o `shown`-ésimo da história (as suas conversas no meio aparecem junto). */
export function storyPrefix(events: readonly SimulationEventRecord[], shown: number): SimulationEventRecord[] {
  let left = shown;
  for (let i = 0; i < events.length; i++) {
    if (isTalk(events[i])) continue;
    if (left === 0) return events.slice(0, i);
    left--;
  }
  return [...events];
}

/**
 * No drama, o que está sempre à vista (o placar, o seu cartão) fica como estava até a história do momento
 * terminar: senão entregaria a missão, o banimento ou quem não desceu para o café.
 * No café, a morte da noite já está no estado antes de simular: só muda depois da revelação.
 */
function useSettled<T extends object>(name: string, live: T, valid: (saved: Partial<T>) => boolean): T {
  const { seasonId, state } = useGame();
  const drama = useDrama();
  const settled = !drama || (state.phaseSimulated ? drama.done : state.phase !== 'BREAKFAST');
  const key = `${name}:${seasonId}`;
  const now = JSON.stringify(live);

  useEffect(() => {
    if (settled) write(key, now);
  }, [settled, key, now]);

  return settled ? live : (parseSaved(read(key), valid) ?? live);
}

function parseSaved<T extends object>(raw: string | null, valid: (saved: Partial<T>) => boolean): T | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<T>;
    return valid(saved) ? (saved as T) : null;
  } catch {
    return null;
  }
}

/** Prêmio, quem está no castelo e eliminados. */
export function useScoreboard(): Scoreboard {
  const { state } = useGame();
  const live = { prizePot: state.prizePot, active: state.activePlayers.length, eliminated: state.eliminatedPlayers.length };
  return useSettled('drama-score', live, (s) => [s.prizePot, s.active, s.eliminated].every((n) => typeof n === 'number'));
}

/** O que o seu cartão mostra e a história pode mudar: o papel, as alianças (sem quem saiu) e o placar das acusações. */
type CardFacts = Pick<PlayerView, 'role' | 'alliances' | 'record'>;

/** O seu cartão: o aliado banido e a acusação certeira só mudam nele depois de contados. */
export function useCardFacts({ role, alliances, record }: PlayerView): CardFacts {
  return useSettled<CardFacts>('drama-card', { role, alliances, record }, (s) => !!s.role && Array.isArray(s.alliances) && typeof s.record?.hits === 'number');
}
