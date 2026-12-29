import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { renderEvent } from '../../../domain/events';
import type { SimulationEventRecord } from '../../../domain/models';
import { EventFeed } from '../auto/EventFeed';
import { useGame } from '../context/GameContext';
import { useDrama } from '../drama/DramaContext';
import { ArrivalStage } from './ArrivalStage';
import styles from './Stage.module.css';
import { Subtitle } from './Subtitle';
import { TableStage } from './TableStage';

/** As duas cenas que quem apresenta conduz (a chegada e a escolha dos Traidores), como no programa: a imagem em cima, a fala de agora embaixo. */
export function OpeningStage() {
  const { state } = useGame();
  const drama = useDrama();
  return drama?.opening ? <Stage key={state.phase} {...drama.opening} next={drama.next} /> : null;
}

interface StageProps {
  told: SimulationEventRecord[];
  ended: boolean;
  next: () => void;
}

/** Leva a tela até a cena, logo abaixo do topo do site (ele fica fixo, e a altura muda com a largura da janela). */
function goTo(scene: HTMLElement | null) {
  if (!scene) return;
  const top = document.querySelector('header')?.offsetHeight ?? 0;
  scene.style.scrollMarginTop = `${top + 6}px`;
  scene.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
}

/** A tela vai até a cena quando ela começa e quando volta de uma pausa. */
function useCue({ told, ended, next }: StageProps) {
  const ref = useRef<HTMLElement>(null);
  const starting = told.length === 1;
  const paused = useRef(ended);
  useEffect(() => {
    if (starting) goTo(ref.current);
  }, [starting]);
  // Temporada manual: a cena para enquanto você escolhe os Traidores. Escolhidos, ela segue sozinha para a próxima linha.
  useEffect(() => {
    if (paused.current && !ended) {
      next();
      goTo(ref.current);
    }
    paused.current = ended;
  }, [ended, next]);
  return ref;
}

function Stage(props: Readonly<StageProps>) {
  const { told, ended } = props;
  const { state, playersById } = useGame();
  const [reviewing, setReviewing] = useState(false);
  const ref = useCue(props);

  const arrival = state.phase === 'ARRIVAL';
  const line = told.at(-1)!;
  return (
    <section ref={ref} className={styles.stage} aria-label={arrival ? 'A chegada ao castelo' : 'A escolha dos Traidores'}>
      {arrival ? <ArrivalStage told={told} ended={ended} /> : <TableStage told={told} ended={ended} />}
      <div className={styles.subtitle} aria-live="polite">
        <Subtitle key={line.id} item={renderEvent(line, playersById)} />
      </div>
      {ended && (
        <div className={styles.review}>
          <Button variant="ghost" size="sm" aria-expanded={reviewing} onClick={() => setReviewing((v) => !v)}>
            {reviewing ? 'Ocultar as falas' : 'Rever as falas'}
          </Button>
          {reviewing && <EventFeed events={told} playersById={playersById} />}
        </div>
      )}
    </section>
  );
}
