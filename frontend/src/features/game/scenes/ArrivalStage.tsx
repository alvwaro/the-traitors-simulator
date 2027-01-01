import type { CSSProperties } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import type { SimulationEventRecord } from '../../../domain/models';
import { cx } from '../../../lib/cx';
import { useGame } from '../context/GameContext';
import { Presenter } from '../host/Presenter';
import styles from './Arrival.module.css';
import { Castle, Gates } from './Castle';
import { halfStep, perRow } from './crowd';
import stage from './Stage.module.css';

/** Mais gente que isso não cabe numa fila só. */
const ONE_ROW = { wide: 12, narrow: 8 };

/** Com quem quem apresenta mexeu: uma pessoa só, ou quem se adiantou e quem se escondeu na pergunta ao grupo. */
function focusOf(line: SimulationEventRecord, id: string): string | false {
  if (line.kind !== 'HOST' || !line.playerIds.length) return false;
  const at = line.playerIds.indexOf(id);
  if (at < 0) return styles.dimmed;
  if (line.playerIds.length === 1) return styles.called;
  return at === 0 ? styles.bold : styles.shy;
}

/** A virada da cena: a fala que põe Traidores de um lado e Fiéis do outro deixa o castelo inteiro vermelho. */
const dividesThem = (text: string) => /Traidor/.test(text) && /Fi(?:el|éis)/.test(text);

interface ArrivalStageProps {
  told: readonly SimulationEventRecord[];
  ended: boolean;
}

/** Em frente ao castelo: os convidados na entrada, as portas se abrindo e quem apresenta no alto da escadaria. */
export function ArrivalStage({ told, ended }: Readonly<ArrivalStageProps>) {
  const { state } = useGame();
  const cast = state.activePlayers;
  const line = told.at(-1)!;
  const entered = told.some((e) => e.kind === 'HOST');
  const wide = perRow(cast.length, ONE_ROW.wide);
  const narrow = perRow(cast.length, ONE_ROW.narrow);

  return (
    <div
      className={cx(
        stage.picture,
        styles.scene,
        entered && styles.open,
        ended && styles.entering,
        dividesThem(line.text) && styles.omen,
        line.kind === 'HOST' && line.playerIds.length === 1 && styles.close,
      )}
      style={{ '--step': told.length, '--wide': wide, '--narrow': narrow } as CSSProperties}
      aria-hidden="true"
    >
      <div className={styles.set}>
        <Castle />
        {entered && <Presenter className={styles.presenter} />}
      </div>
      <div className={styles.crowd}>
        {cast.map((p, i) => (
          <div
            key={p.id}
            className={cx(styles.guest, focusOf(line, p.id))}
            style={{ '--i': i, '--wide-half': halfStep(i, cast.length, wide), '--narrow-half': halfStep(i, cast.length, narrow) } as CSSProperties}
          >
            <Portrait name={p.name} imageUrl={p.imageUrl} size="xs" hideName eager />
          </div>
        ))}
      </div>
      <div className={styles.tint} />
      <div className={styles.shade} />
      {told.length === 1 && <Gates />}
    </div>
  );
}
