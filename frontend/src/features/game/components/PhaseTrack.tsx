import { phaseShortLabel } from '../../../domain/labels';
import { trackFor } from '../../../domain/phaseTrack';
import { cx } from '../../../lib/cx';
import { useGame } from '../context/GameContext';
import { useMoment } from '../context/MomentContext';
import styles from './PhaseTrack.module.css';

/** Trilha dos momentos do dia, com o atual em destaque (na revelação final, a das fases). */
export function PhaseTrack() {
  const { state } = useGame();
  const { moment } = useMoment();
  if (!state.day || !state.phase) return null;
  if (moment?.steps?.length) return <Track steps={moment.steps} current={moment.key} />;
  const phases = trackFor(state.day, state.phase, state.season.status === 'ENDGAME' || state.season.status === 'FINISHED');
  return <Track steps={phases.map((phase) => ({ key: phase, label: phaseShortLabel[phase] }))} current={state.phase} />;
}

function Track({ steps, current }: Readonly<{ steps: { key: string; label: string }[]; current: string }>) {
  const at = steps.findIndex((s) => s.key === current);
  return (
    <ol className={cx(styles.track, steps.length > 4 && styles.moments)}>
      {steps.map((step, index) => (
        <li key={step.key} className={cx(styles.step, index < at && styles.done, index === at && styles.current)} aria-current={index === at ? 'step' : undefined}>
          <span className={styles.index}>{index + 1}</span>
          <span className={styles.label}>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}
