import { Portrait } from '../../../components/player/Portrait';
import type { Player } from '../../../domain/models';
import { cx } from '../../../lib/cx';
import styles from './Rivalry.module.css';

interface VersusProps {
  /** Os dois nomes do embate. */
  players: readonly Player[];
  /** Com ele, os retratos viram a escolha do voto. */
  onPick?: (id: string) => void;
  pickedId?: string | null;
  /** Quem está jogando: o próprio retrato não é uma escolha. */
  meId?: string;
  /** A adaga cai na mesa: só quando o embate está sendo contado. */
  strikes?: boolean;
}

/** Os dois nomes frente a frente, com uma adaga fincada na mesa entre eles. */
export function Versus({ players, onPick, pickedId, meId, strikes }: Readonly<VersusProps>) {
  const [left, right] = players.map((p) => (
    <div key={p.id} className={styles.side}>
      <Portrait
        name={p.name}
        imageUrl={p.imageUrl}
        status={p.status}
        size="md"
        caption={p.id === meId ? 'Você' : undefined}
        selected={p.id === pickedId}
        onClick={onPick && p.id !== meId ? () => onPick(p.id) : undefined}
      />
    </div>
  ));
  return (
    <div className={cx(styles.versus, strikes && styles.strikes)}>
      {left}
      <Dagger />
      {right}
    </div>
  );
}

/** A adaga dos Traidores, de ponta para baixo. */
function Dagger() {
  return (
    <svg className={styles.dagger} viewBox="0 0 64 210" aria-hidden="true">
      <ellipse className={styles.crack} cx="32" cy="202" rx="26" ry="5" />
      <g className={styles.blade}>
        <circle cx="32" cy="11" r="8.5" fill="#c9a24a" />
        <circle cx="32" cy="11" r="4" fill="#7a1f2b" />
        <path d="M27 19h10l2.5 39h-15z" fill="#7a2a33" />
        <path d="M26.4 29l11 5M25.8 39l12 5M25.3 49l13 5" stroke="#e0bd68" strokeWidth="2" />
        <path d="M5 57c9-5 18 3 27 1s18-6 27-1c2 7-4 11-11 9c-10-3-22-3-32 0c-7 2-13-2-11-9z" fill="#c9a24a" />
        <path d="M22 66h10v136l-7-34z" fill="#d9d2c5" />
        <path d="M42 66H32v136l7-34z" fill="#8f877a" />
      </g>
    </svg>
  );
}
