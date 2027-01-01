import type { CSSProperties } from 'react';
import { ringOfFire } from './circle';
import styles from './Fire.module.css';

const RING = ringOfFire(34);
/** As línguas da fogueira: [do meio, largura, altura], em % da altura do quadro, da mais funda à mais próxima. */
const TONGUES = [
  [-5, 11, 19],
  [5.4, 11, 17],
  [0.4, 15, 27],
  [-3, 8, 14],
  [3.4, 7.5, 12.5],
];
const SPARKS = [-7, 4, -2, 8, 1, -5];

const OUTER = 'M54 2C57 28 89 54 89 97C89 129 71 149 48 149C25 149 10 129 12 101C13 80 27 70 32 47C40 55 42 62 43 70C52 52 47 25 54 2z';
const CORE = 'M51 72C55 89 70 100 68 122C66 140 58 148 48 148C38 148 30 138 31 123C32 108 47 98 51 72z';
const BOTH = ['before', 'after'] as const;

/** As duas cores de cada chama: a de antes, que se apaga, e a de agora. Mudam com a cena (ver Fire.module.css). */
export function FlameColors() {
  return (
    <svg className={styles.colors}>
      <defs>
        {BOTH.map((when) => (
          <linearGradient key={when} id={`chama-${when}`} className={styles[`${when}Colors`]} x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--outer)', stopOpacity: 0.9 }} />
            <stop offset="0.5" style={{ stopColor: 'var(--outer)' }} />
            <stop offset="0.86" style={{ stopColor: 'var(--inner)' }} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

/** Uma chama. Metade delas é espelhada, para não parecerem todas iguais. */
function Flame({ flipped }: Readonly<{ flipped: boolean }>) {
  return (
    <svg className={styles.lick} viewBox="0 0 100 150" preserveAspectRatio="none">
      {BOTH.map((when) => (
        <g key={when} className={styles[when]} transform={flipped ? 'matrix(-1 0 0 1 100 0)' : undefined}>
          <path d={OUTER} fill={`url(#chama-${when})`} />
          <path d={CORE} fill="#fff6d6" opacity="0.92" />
        </g>
      ))}
    </svg>
  );
}

/** As pedras em volta da lenha: as do fundo ficam atrás do fogo, as da frente na frente dele. */
const STONES = Array.from({ length: 15 }, (_, i) => {
  const angle = (i / 15) * 2 * Math.PI;
  return { x: 130 + Math.sin(angle) * 104, y: 44 - Math.cos(angle) * 25, size: 15 + ((i * 7) % 5), front: Math.cos(angle) < 0.2 };
});

function Stones({ front }: Readonly<{ front: boolean }>) {
  return (
    <svg className={front ? styles.stonesFront : styles.stonesBack} viewBox="0 0 260 90">
      {!front && <ellipse cx="130" cy="46" rx="98" ry="25" fill="#1a0e09" />}
      {front && (
        <g stroke="#1a0f0a" strokeWidth="2">
          <path d="M60 58L178 30l6 12L66 72z" fill="#4a2c1a" />
          <path d="M200 60L84 28l-6 12L194 73z" fill="#5b3820" />
          <path d="M70 64L186 60v13L72 78z" fill="#3a2214" />
        </g>
      )}
      {STONES.filter((s) => s.front === front).map(({ x, y, size }) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={size} ry={size * 0.66} fill={front ? '#2b2420' : '#55443a'} />
          <ellipse cx={x + (130 - x) * 0.05} cy={y - (front ? 3 : -2)} rx={size * 0.76} ry={size * 0.4} fill={front ? '#54473e' : '#7d6352'} />
        </g>
      ))}
    </svg>
  );
}

/** O círculo de chamas no chão e, no meio, a fogueira. */
export function RingOfFire() {
  return (
    <>
      {RING.map(({ x, y, depth, along }, i) => (
        <span key={i} className={styles.flame} style={{ '--x': x, '--y': y, '--s': 0.5 + depth * 0.75, '--along': along, '--i': i, zIndex: depth < 0.5 ? 1 : 12 } as CSSProperties}>
          <Flame flipped={i % 2 === 1} />
        </span>
      ))}
      <div className={styles.pit}>
        <Stones front={false} />
        {TONGUES.map(([x, w, h], i) => (
          <span key={x} className={styles.tongue} style={{ '--x': x, '--tw': w, '--th': h, '--i': i * 3 } as CSSProperties}>
            <Flame flipped={i % 2 === 1} />
          </span>
        ))}
        <Stones front />
        {SPARKS.map((x, i) => (
          <span key={x} className={styles.spark} style={{ '--x': x, '--i': i } as CSSProperties} />
        ))}
      </div>
    </>
  );
}
