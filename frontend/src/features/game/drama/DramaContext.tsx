import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { actsOf, type Act } from '../../../domain/acts';
import { beatsOf } from '../../../domain/beats';
import { isTalk, momentEventsOf } from '../../../domain/events';
import { momentOf } from '../../../domain/moments';
import type { PlayerView, SimulationEventRecord } from '../../../domain/models';
import { introLength, sceneOf, type SceneKind } from '../../../domain/scenes';
import { useGame } from '../context/GameContext';
import { useMoment } from '../context/MomentContext';

/** A cena que está no palco. */
export interface StagedScene {
  kind: SceneKind;
  /** Todas as linhas dela e as que já foram contadas. */
  lines: SimulationEventRecord[];
  told: SimulationEventRecord[];
  ended: boolean;
  /** A linha de agora é dela: a imagem e a legenda mudam sem sair do lugar. */
  live: boolean;
  /** A história leva até ela, e a tela vai junto. Senão, a cena espera no fim do que ainda há para ler. */
  cued: boolean;
}

/** O passo a passo de um momento: no modo drama, a história inteira; sem ele, só as cenas e os atos da mesa. */
export interface Drama {
  /** Modo drama: a tela acompanha cada acontecimento que aparece. */
  paced: boolean;
  /** Quantos acontecimentos da história já estão na narrativa. */
  shown: number;
  /** Onde o passo a passo está, e quantos passos são. */
  step: number;
  total: number;
  /** Tudo já apareceu: o resto da tela (resultado, escolhas, avançar) pode aparecer. */
  done: boolean;
  next: () => void;
  all: () => void;
  /** A cena do momento, a partir do instante em que ela começa. */
  scene: StagedScene | null;
  /** O ato que a mesa está vendo agora: uma rodada de votos ou a saída de alguém. */
  act: Act | null;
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

/**
 * Modo drama (temporada jogável com a opção ligada): os acontecimentos de cada momento aparecem um de cada vez,
 * e o jogador avança quando terminar de ler. O primeiro já aparece; as suas conversas aparecem na hora.
 * As cenas são contadas assim em qualquer temporada, menos a do café: todo dia tem um, e sem o drama ela passa sozinha.
 * Os votos e os banimentos da mesa também param a história, em qualquer temporada simulada.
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
  const full = state.season.mode === 'PLAYER' && !!state.season.drama && !!phase && phase !== 'FINALE';
  const scene = useMemo(() => {
    const found = sceneOf(story, phase);
    return full || found?.kind !== 'BREAKFAST' ? found : null;
  }, [story, phase, full]);
  const beats = useMemo(() => beatsOf(story, { everyLine: full, scene, acts: actsOf(story, phase) }), [story, full, scene, phase]);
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
    const total = beats.length;
    if (!full && !total) return null;
    // Ao abrir o momento, no drama, a fala que o apresenta vem junto do primeiro acontecimento.
    const intro = full && scene?.from !== 0 ? introLength(story) : 0;
    const opening = beats.find((beat) => beat.told > intro)?.step ?? total;
    const step = Math.min(total, Math.max(seen, opening));
    const done = step === total;
    const { told, act = null } = beats[step - 1] ?? { told: 0 };
    const started = !!scene && told > scene.from;
    // Uma cena ou um ato que ainda vai começar não passa batido: "mostrar tudo" leva até ele.
    const stop = beats.find((beat) => beat.step > step && (beat.act || beat.told - 1 === scene?.from));
    const narrated = done ? story.length : told;
    return {
      paced: full,
      shown: act ? act.from : narrated,
      step,
      total,
      done,
      next: () => go(step + 1),
      all: () => go(stop?.step ?? total),
      act,
      scene: started
        ? {
            kind: scene.kind,
            lines: story.slice(scene.from, scene.to),
            told: story.slice(scene.from, Math.min(told, scene.to)),
            ended: told >= scene.to,
            live: told <= scene.to,
            cued: full || scene.from === 0,
          }
        : null,
    };
  }, [full, scene, story, beats, seen, go]);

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

/** O que a narrativa mostra agora: até onde o drama contou, sem as linhas que estão no palco. */
export function useNarrative(events: readonly SimulationEventRecord[]): SimulationEventRecord[] {
  const drama = useDrama();
  return useMemo(() => {
    if (!drama) return [...events];
    const staged = new Set(drama.scene?.lines.map((e) => e.id));
    return storyPrefix(events, drama.shown).filter((e) => !staged.has(e.id));
  }, [drama, events]);
}

/**
 * No drama, o que está sempre à vista (o placar, o seu cartão) fica como estava até a história do momento
 * terminar: senão entregaria a missão, o banimento ou quem não desceu para o café.
 * No café, a morte da noite já está no estado antes de simular: só muda depois da revelação.
 * Na final, a história também para no meio, à espera da sua escolha, com alguém já fora do jogo.
 */
function useSettled<T extends object>(name: string, live: T, valid: (saved: Partial<T>) => boolean): T {
  const { seasonId, state } = useGame();
  const drama = useDrama();
  const settled = !drama || (drama.done && (state.phaseSimulated || state.phase !== 'BREAKFAST'));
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
