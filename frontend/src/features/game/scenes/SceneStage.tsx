import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Button } from '../../../components/ui/Button';
import { momentEventsOf, renderEvent } from '../../../domain/events';
import type { SimulationEventRecord } from '../../../domain/models';
import { momentOf } from '../../../domain/moments';
import { isMorningNews, sceneOf, type SceneKind } from '../../../domain/scenes';
import { cx } from '../../../lib/cx';
import { EventFeed } from '../auto/EventFeed';
import { useGame } from '../context/GameContext';
import { useDrama, type StagedScene } from '../drama/DramaContext';
import { StepBar } from '../drama/StepBar';
import { ArrivalStage } from './ArrivalStage';
import { BreakfastStage } from './BreakfastStage';
import { FireStage } from './FireStage';
import styles from './Stage.module.css';
import { Subtitle } from './Subtitle';
import { TableStage } from './TableStage';

/** O que a imagem de uma cena recebe: as linhas dela, até onde já foram contadas, e se acabou. */
export interface PictureProps {
  lines: readonly SimulationEventRecord[];
  told: readonly SimulationEventRecord[];
  ended: boolean;
}

const SCENES: Record<SceneKind, { label: string; picture: (props: PictureProps) => ReactNode }> = {
  ARRIVAL: { label: 'A chegada ao castelo', picture: (props) => <ArrivalStage {...props} /> },
  SELECTION: { label: 'A escolha dos Traidores', picture: (props) => <TableStage {...props} /> },
  BREAKFAST: { label: 'A entrada no café da manhã', picture: (props) => <BreakfastStage {...props} /> },
  REVEAL: { label: 'A revelação no Fogo da Verdade', picture: (props) => <FireStage {...props} /> },
};

/** A cena do momento, como no programa: a imagem em cima, a linha de agora embaixo. */
export function SceneStage() {
  const drama = useDrama();
  if (!drama) return <MorningPicture />;
  if (!drama.scene) return null;
  const stage = <Stage key={drama.scene.kind} {...drama.scene} next={drama.next} />;
  if (drama.scene.cued) return stage;
  // Quem desce lendo encontra a cena no fim da narrativa: a barra só aparece junto com ela.
  return (
    <div>
      {stage}
      {!drama.done && <StepBar step={drama.step} total={drama.total} next={drama.next} all={drama.all} />}
    </div>
  );
}

/** Sem o modo drama, a narrativa do café vem inteira: em cima dela, a entrada no salão passa sozinha, sem legenda nem botão. */
function MorningPicture() {
  const { state, today } = useGame();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useSeen(ref);
  const since = momentOf(state)?.since ?? 0;
  const lines = useMemo(() => {
    if (state.phase !== 'BREAKFAST') return [];
    const story = momentEventsOf(today, state.phase, since);
    const scene = sceneOf(story, state.phase);
    return scene ? story.slice(scene.from, story.findIndex(isMorningNews) + 1) : [];
  }, [state.phase, today, since]);
  if (!lines.length) return null;
  return (
    <div ref={ref} className={cx(styles.stage, !seen && styles.waiting)}>
      <BreakfastStage lines={lines} told={lines} unattended />
    </div>
  );
}

interface StageProps extends Omit<StagedScene, 'live'> {
  next: () => void;
}

/** Leva a tela até a cena, logo abaixo do topo do site (ele fica fixo, e a altura muda com a largura da janela). */
function goTo(scene: HTMLElement | null) {
  if (!scene) return;
  const top = document.querySelector('header')?.offsetHeight ?? 0;
  scene.style.scrollMarginTop = `${top + 6}px`;
  scene.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
}

/** A cena só se mexe a partir do instante em que aparece na tela: quem ainda está lendo o que vem antes não perde o começo. */
function useSeen(ref: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(() => !('IntersectionObserver' in globalThis));
  useEffect(() => {
    if (seen || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { rootMargin: '0px 0px -35% 0px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen, ref]);
  return seen;
}

/** A tela vai até a cena quando a história chega a ela (ou, se ela esperava no fim da narrativa, quando você a começa) e quando volta de uma pausa. */
function useCue({ told, ended, cued, next }: Pick<StageProps, 'told' | 'ended' | 'cued' | 'next'>) {
  const ref = useRef<HTMLElement>(null);
  const starting = told.length === (cued ? 1 : 2);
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

/** Uma cena no palco. Quem chama diz até onde ela já foi contada (e tem o botão de avançar). */
export function Stage({ kind, lines, told, ended, cued, next }: Readonly<StageProps>) {
  const { playersById } = useGame();
  const [reviewing, setReviewing] = useState(false);
  const ref = useCue({ told, ended, cued, next });
  const seen = useSeen(ref);
  const { label, picture } = SCENES[kind];
  const line = told.at(-1)!;
  return (
    <section ref={ref} className={cx(styles.stage, !seen && styles.waiting)} aria-label={label}>
      {picture({ lines, told, ended })}
      <div className={styles.subtitle} aria-live="polite">
        <Subtitle key={line.id} kind={kind} item={renderEvent(line, playersById)} />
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
