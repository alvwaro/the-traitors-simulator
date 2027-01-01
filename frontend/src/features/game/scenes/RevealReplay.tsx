import { useCallback, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { eventsOf, isTalk } from '../../../domain/events';
import { sceneOf } from '../../../domain/scenes';
import { useGame } from '../context/GameContext';
import { StepBar } from '../drama/StepBar';
import { Stage } from './SceneStage';
import styles from './Stage.module.css';

/** Na final de uma temporada simulada, a revelação pode ser vista de novo, ou pela primeira vez, se você simulou até o fim. */
export function RevealReplay() {
  const { today } = useGame();
  const lines = useMemo(() => {
    const story = eventsOf(today, 'ENDGAME_ROUND_TABLE').filter((e) => !isTalk(e));
    const scene = sceneOf(story, 'ENDGAME_ROUND_TABLE');
    return scene ? story.slice(scene.from, scene.to) : [];
  }, [today]);
  const [step, setStep] = useState(0);
  const next = useCallback(() => setStep((n) => n + 1), []);
  if (!lines.length) return null;
  if (!step) {
    return (
      <p className={styles.replay}>
        <Button variant="ghost" onClick={next}>
          Ver a revelação no Fogo da Verdade
        </Button>
      </p>
    );
  }
  const ended = step >= lines.length;
  return (
    <div className={styles.replay}>
      <Stage kind="REVEAL" lines={lines} told={lines.slice(0, step)} ended={ended} cued next={next} />
      {!ended && <StepBar step={step} total={lines.length} next={next} all={() => setStep(lines.length)} />}
    </div>
  );
}
