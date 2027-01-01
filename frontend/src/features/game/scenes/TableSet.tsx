import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import { roundTableImage } from '../../../config/roundTableImage';
import type { Player } from '../../../domain/models';
import { useImageAvailable } from '../../../hooks/useImageAvailable';
import { cx } from '../../../lib/cx';
import { Presenter } from '../host/Presenter';
import { seatStyles } from './seats';
import styles from './Table.module.css';

/** As velas sobre a mesa: do meio dela, em % da altura do quadro (com as vendas, só a primeira continua acesa). */
const CANDLES = [
  [0, 2],
  [-15, -4],
  [15, -4],
  [-24, 4],
  [24, 4],
];

/** O que muda no lugar de alguém: a classe, os atributos e o que aparece junto do retrato. */
export interface SeatLook {
  className?: string;
  children?: ReactNode;
  [data: `data-${string}`]: true | undefined;
}

interface TableSetProps {
  cast: readonly Player[];
  look: (player: Player) => SeatLook;
  /** O que mais há no quadro, na frente da mesa. */
  children?: ReactNode;
}

/** A mesa redonda: o salão à luz de velas, quem apresenta à cabeceira e cada um no seu lugar. */
export function TableSet({ cast, look, children }: Readonly<TableSetProps>) {
  const hasImage = useImageAvailable(roundTableImage.src);
  const places = useMemo(() => seatStyles(cast.length), [cast.length]);
  return (
    <div className={styles.set}>
      <div className={styles.hall} />
      <Presenter className={styles.presenter} />
      <div className={styles.rim} />
      <div className={styles.board}>{hasImage && <img src={roundTableImage.src} alt="" style={{ width: `${100 / (1 - 2 * roundTableImage.crop)}%` }} />}</div>
      {CANDLES.map(([x, y], i) => (
        <span key={x} className={styles.candle} style={{ '--x': x, '--y': y, '--i': i } as CSSProperties} />
      ))}
      {cast.map((player, i) => {
        const { className, children: extra, ...data } = look(player);
        return (
          <div key={player.id} className={cx(styles.seat, className)} style={places[i]} {...data}>
            <Portrait name={player.name} imageUrl={player.imageUrl} size="xs" hideName eager />
            {extra}
          </div>
        );
      })}
      {children}
    </div>
  );
}
