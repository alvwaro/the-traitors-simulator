import { samePlan } from '@traitors/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/services';
import { useToast } from '../../../components/feedback/ToastProvider';
import type { Season } from '../../../domain/models';
import { isPlayable, type PlanDraft } from './planDraft';

/** Espera antes de gravar: arrastar um controle ou clicar várias vezes seguidas vira uma gravação só. */
const SAVE_DELAY_MS = 400;

export type SaveState = 'idle' | 'saving' | 'saved' | 'incomplete';

const same = (a: PlanDraft, b: PlanDraft) => a.missionPool === b.missionPool && samePlan(a.plan, b.plan);

/**
 * O roteiro de uma temporada em preparação: cada mudança aparece na hora e é gravada em seguida, sem botão de salvar.
 * As gravações saem uma de cada vez, sempre com o roteiro mais novo; se uma falhar, a tela volta ao último gravado.
 */
export function useSavedPlan(season: Pick<Season, 'id' | 'missionPool' | 'plan'>) {
  const { seasons } = useServices();
  const toast = useToast();
  const [draft, setDraft] = useState<PlanDraft>(() => ({ missionPool: season.missionPool, plan: season.plan }));
  const [state, setState] = useState<SaveState>('idle');
  const latest = useRef(draft);
  const saved = useRef(draft);
  const timer = useRef<number>(undefined);
  const running = useRef<Promise<boolean> | null>(null);

  const show = useCallback((next: PlanDraft) => {
    latest.current = next;
    setDraft(next);
  }, []);

  const save = useCallback(async (): Promise<boolean> => {
    while (!same(latest.current, saved.current)) {
      const sending = latest.current;
      if (!isPlayable(sending.plan)) return false;
      try {
        await seasons.update(season.id, { missionPool: sending.missionPool, plan: sending.plan });
        saved.current = sending;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Não deu para salvar');
        // Se já houver uma mudança mais nova, ela ainda pode dar certo: tenta de novo com ela.
        if (latest.current === sending) {
          show(saved.current);
          setState('idle');
          return false;
        }
      }
    }
    setState((now) => (now === 'saving' ? 'saved' : now));
    return true;
  }, [seasons, season.id, toast, show]);

  /** Grava já o que estiver esperando. Devolve se o roteiro na tela é o que está gravado. */
  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current);
    running.current ??= save().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [save]);

  const change = useCallback(
    (next: PlanDraft) => {
      show(next);
      setState(isPlayable(next.plan) ? 'saving' : 'incomplete');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [show, flush],
  );

  // Quem sai da página logo depois de mudar algo não perde a mudança.
  useEffect(() => () => void flush(), [flush]);

  return { draft, change, flush, state };
}
