import { useEffect, useRef } from 'react';
import { useDrama } from './DramaContext';
import styles from './Drama.module.css';
import { StepBar } from './StepBar';

/**
 * Barra do modo drama: mostra o próximo acontecimento (ou o resto de uma vez).
 * A cada passo, a tela acompanha o que acabou de aparecer (nas cenas, a imagem e a legenda não saem do lugar).
 */
export function DramaControls() {
  const drama = useDrama();
  const anchor = useRef<HTMLDivElement>(null);
  const step = drama?.step ?? 0;
  const live = !!drama?.scene?.live;
  const previous = useRef(step);
  useEffect(() => {
    if (step > previous.current && !live) anchor.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    previous.current = step;
  }, [step, live]);

  // A cena que espera no fim da narrativa tem a própria barra (SceneStage).
  if (!drama || drama.scene?.cued === false) return null;
  return (
    <>
      <div ref={anchor} className={styles.anchor} aria-hidden="true" />
      {!drama.done && <StepBar step={drama.step} total={drama.total} next={drama.next} all={drama.all} />}
    </>
  );
}
