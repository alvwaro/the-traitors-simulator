import { useEffect, useId, useRef, useState } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import { chestColor, chestLabel } from '../../../domain/chests';
import type { RoundTableChest } from '../../../domain/models';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { cx } from '../../../lib/cx';
import { useGame } from '../context/GameContext';
import { ChestArt, chestState } from './ChestArt';
import styles from './Chests.module.css';

/** Abertura na tela: uma pausa, um baú de cada vez e outra pausa antes de revelar o banido. */
const OPENING_MS = { first: 700, step: 750, end: 1100 };

interface OpenedChestsProps {
  chests: readonly RoundTableChest[];
  /** Acabaram de ser abertos: abrem um por um e `onOpened` avisa no fim (aí vem a revelação do banido). */
  opening?: boolean;
  onOpened?: () => void;
}

/**
 * Os Baús do Acaso abertos: o escudo de cada um, o baú vazio e o banido em destaque.
 * (A arte deles fica em "Estilizar baús", com os outros botões de arte.)
 */
export function OpenedChests({ chests, opening = false, onOpened }: Readonly<OpenedChestsProps>) {
  const { playersById } = useGame();
  const titleId = useId();
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const sorted = [...chests].sort((a, b) => a.chest - b.chest);
  const [shown, setShown] = useState(opening ? 0 : sorted.length);
  const onOpenedRef = useRef(onOpened);
  onOpenedRef.current = onOpened;

  useEffect(() => {
    if (!opening) return undefined;
    if (shown >= sorted.length) {
      const done = setTimeout(() => onOpenedRef.current?.(), reduced ? 0 : OPENING_MS.end);
      return () => clearTimeout(done);
    }
    let delay = OPENING_MS.step;
    if (reduced) delay = 0;
    else if (shown === 0) delay = OPENING_MS.first;
    const next = setTimeout(() => setShown((n) => n + 1), delay);
    return () => clearTimeout(next);
  }, [opening, shown, sorted.length, reduced]);

  const done = shown >= sorted.length;

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <div className={styles.header}>
        <h3 id={titleId} className={styles.revealTitle}>
          {done ? 'Os Baús do Acaso foram abertos' : 'Os Baús do Acaso estão sendo abertos...'}
        </h3>
        <p className={styles.hint}>O escudo dos baús vale só para este desempate: não protege de assassinato nem de banimentos futuros.</p>
      </div>

      <ol className={styles.slots}>
        {sorted.map((c, i) => {
          const player = playersById.get(c.playerId);
          const open = i < shown;
          const color = chestLabel(c.chest);
          let outcome = 'Fechado';
          if (open) outcome = c.empty ? 'Vazio · banido(a)' : 'Escudo';
          return (
            <li key={c.id} className={cx(styles.slot, open && c.empty && styles.doomed)}>
              <div className={cx(styles.pair, open && opening && styles.justOpened)}>
                <Portrait name={player?.name ?? '?'} imageUrl={player?.imageUrl ?? null} status={open && c.empty ? 'BANISHED' : undefined} size="sm" hideName />
                <ChestArt color={chestColor(c.chest).hex} state={chestState(open, c.empty)} width={84} label={`${color}: ${outcome.toLowerCase()}`} />
              </div>
              <p className={styles.name}>{player?.name ?? '?'}</p>
              <p className={cx(styles.outcome, open && (c.empty ? styles.empty : styles.shield))}>
                {color} · {outcome}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
