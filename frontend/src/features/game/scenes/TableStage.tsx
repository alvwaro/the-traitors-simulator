import { blindfoldCue } from '@traitors/shared';
import { useMemo, type CSSProperties } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import { roundTableImage } from '../../../config/roundTableImage';
import type { SimulationEventRecord } from '../../../domain/models';
import { useImageAvailable } from '../../../hooks/useImageAvailable';
import { cx } from '../../../lib/cx';
import { useGame } from '../context/GameContext';
import { Presenter } from '../host/Presenter';
import { seatedInFront, seatPlans, type SeatPlan } from './seats';
import stage from './Stage.module.css';
import styles from './Table.module.css';

/** As velas sobre a mesa: do meio dela, em % da altura do quadro (com as vendas, só a primeira continua acesa). */
const CANDLES = [
  [0, 2],
  [-15, -4],
  [15, -4],
  [-24, 4],
  [24, 4],
];

/** De olhos vendados? Vale a última linha que pôs ou tirou as vendas. */
const blindfolded = (told: readonly SimulationEventRecord[]) => told.map((e) => blindfoldCue(e.text)).findLast((cue) => cue !== null) === 'ON';

interface TableStageProps {
  told: readonly SimulationEventRecord[];
  ended: boolean;
}

/**
 * A mesa redonda na escolha dos Traidores. Quem assiste vê tudo: as vendas, a vela dando a volta na mesa e cada toque
 * no ombro. Quem joga está de venda: a tela escurece, e só o próprio ombro conta.
 */
export function TableStage({ told, ended }: Readonly<TableStageProps>) {
  const { state } = useGame();
  const hasImage = useImageAvailable(roundTableImage.src);
  const me = state.player?.playerId;
  const cast = useMemo(() => seatedInFront(state.activePlayers, me), [state.activePlayers, me]);
  const plans = useMemo(() => seatPlans(cast.length), [cast.length]);

  const line = told.at(-1)!;
  const dark = blindfolded(told);
  const blind = dark && !!me;
  const tap = line.kind === 'SECRET' ? line.playerIds[0] : null;
  const tapped = new Set(me ? [] : told.filter((e) => e.kind === 'SECRET').flatMap((e) => e.playerIds));

  return (
    <div
      className={cx(
        stage.picture,
        styles.scene,
        dark && styles.dark,
        blind && styles.blind,
        tap && styles.touch,
        blind && line.isPrivate && !tap && styles.heartbeat,
        // Na temporada manual, a cena para de vendas postas enquanto você escolhe: ainda não é o fim.
        ended && !dark && styles.over,
      )}
      style={{ '--step': told.length, '--ww': plans.wide.width, '--nw': plans.narrow.width } as CSSProperties}
      data-view={blind ? 'vendado' : 'mesa'}
      aria-hidden="true"
    >
      <div className={styles.set}>
        <div className={styles.hall} />
        <Presenter className={styles.presenter} />
        <div className={styles.rim} />
        <div className={styles.board}>{hasImage && <img src={roundTableImage.src} alt="" style={{ width: `${100 / (1 - 2 * roundTableImage.crop)}%` }} />}</div>
        {CANDLES.map(([x, y], i) => (
          <span key={x} className={styles.candle} style={{ '--x': x, '--y': y, '--i': i } as CSSProperties} />
        ))}
        {cast.map((p, i) => (
          <div
            key={p.id}
            className={cx(styles.seat, tapped.has(p.id) && styles.tapped, p.id === tap && styles.now)}
            data-tapped={tapped.has(p.id) || undefined}
            style={seatVars(plans, i)}
          >
            <Portrait name={p.name} imageUrl={p.imageUrl} size="xs" hideName eager />
          </div>
        ))}
        {/* os passos: uma vela dando a volta na mesa */}
        <div className={styles.orbit}>
          <span />
        </div>
      </div>
      {me && (
        <div className={styles.cloth}>
          <span />
          <span />
        </div>
      )}
      <div className={styles.shade} />
    </div>
  );
}

/** O lugar de cada um nos dois quadros; quem está no fundo aparece menor e atrás da mesa. */
function seatVars(plans: { wide: SeatPlan; narrow: SeatPlan }, index: number): CSSProperties {
  const wide = plans.wide.seats[index];
  const narrow = plans.narrow.seats[index];
  const scale = (depth: number) => 0.84 + depth * 0.3;
  return {
    '--i': index,
    '--x': wide.x,
    '--y': wide.y,
    '--s': scale(wide.depth),
    '--nx': narrow.x,
    '--ny': narrow.y,
    '--ns': scale(narrow.depth),
    zIndex: wide.depth < 0.42 ? 1 : 10 + Math.round(wide.depth * 10),
  } as CSSProperties;
}
