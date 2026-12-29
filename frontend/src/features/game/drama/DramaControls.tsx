import { useEffect, useRef } from 'react';
import { Button } from '../../../components/ui/Button';
import { useDrama } from './DramaContext';
import styles from './Drama.module.css';

/**
 * Barra do modo drama: mostra o próximo acontecimento (ou o resto de uma vez).
 * A cada passo, a tela acompanha o que acabou de aparecer (nas cenas de abertura, a imagem e a legenda não saem do lugar).
 */
export function DramaControls() {
  const drama = useDrama();
  const anchor = useRef<HTMLDivElement>(null);
  const step = drama?.step ?? 0;
  const inScene = drama?.opening?.told.length === step;
  const previous = useRef(step);
  useEffect(() => {
    if (step > previous.current && !inScene) anchor.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    previous.current = step;
  }, [step, inScene]);

  if (!drama) return null;
  return (
    <>
      <div ref={anchor} className={styles.anchor} aria-hidden="true" />
      {!drama.done && (
        <div className={styles.bar} role="group" aria-label="Avançar na história" data-docked>
          <span className={styles.count}>
            {drama.step} de {drama.total}
          </span>
          <Button variant="quiet" size="sm" onClick={drama.all}>
            Mostrar tudo
          </Button>
          <Button onClick={drama.next}>Próximo</Button>
        </div>
      )}
    </>
  );
}
