import type { SaveState } from './useSavedPlan';
import styles from './Plan.module.css';

const TEXT: Record<SaveState, string> = {
  idle: 'Cada mudança é salva na hora',
  saving: 'Salvando…',
  saved: 'Mudanças salvas',
  incomplete: 'Falta escolher uma missão',
};

/** A situação das mudanças: aqui não há botão de salvar. */
export function SaveStatus({ state }: Readonly<{ state: SaveState }>) {
  return (
    <p className={styles.status} aria-live="polite">
      {TEXT[state]}
    </p>
  );
}
