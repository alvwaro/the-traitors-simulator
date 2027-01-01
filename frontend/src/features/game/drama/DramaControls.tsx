import { useEffect, useRef } from 'react';
import { Button } from '../../../components/ui/Button';
import { claimFocus } from '../../../lib/focus';
import { useDrama } from './DramaContext';
import styles from './Drama.module.css';
import { DockedBar, StepBar } from './StepBar';

/**
 * Barra do modo drama: mostra o próximo acontecimento (ou o resto de uma vez).
 * A cada passo, a tela acompanha o que acabou de aparecer (nas cenas, a imagem e a legenda não saem do lugar). Sem o
 * drama, o que vem depois de um ato aparece de uma vez, e a tela fica onde está: a leitura continua dali.
 * Os atos da mesa têm a própria barra: esta volta quando eles acabam.
 */
export function DramaControls() {
  const drama = useDrama();
  const anchor = useRef<HTMLDivElement>(null);
  const step = drama?.step ?? 0;
  const follows = !!drama?.paced && !drama.scene?.live;
  const previous = useRef(step);
  useEffect(() => {
    if (step > previous.current && follows) anchor.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    previous.current = step;
  }, [step, follows]);

  const proceed = useRef<HTMLButtonElement>(null);
  const acting = !!drama?.act;
  const acted = useRef(acting);
  useEffect(() => {
    if (acted.current && !acting) claimFocus(proceed.current);
    acted.current = acting;
  }, [acting]);

  // A cena que espera no fim da narrativa tem a própria barra (SceneStage).
  if (!drama || acting || drama.scene?.cued === false) return null;
  return (
    <>
      <div ref={anchor} className={styles.anchor} aria-hidden="true" />
      {!drama.done && (drama.paced || drama.scene) && <StepBar step={drama.step} total={drama.total} next={drama.next} all={drama.all} nextRef={proceed} />}
      {/* Sem o modo drama, a história só para aqui entre os votos e a saída: o que decidiu está logo acima. */}
      {!drama.done && !drama.paced && !drama.scene && (
        <DockedBar label="Avançar na história" status="A mesa já decidiu">
          <Button ref={proceed} onClick={drama.next}>
            Continuar
          </Button>
        </DockedBar>
      )}
    </>
  );
}
