import { cx } from '../../../lib/cx';
import styles from './Breakfast.module.css';

/** O que a porta faz enquanto uma linha é contada. */
export type DoorMove = 'closed' | 'passing' | 'waiting' | 'closing' | 'presenting';

/** Como no castelo: 9 unidades são 1% da altura do quadro, e o desenho sobra dos lados para as janelas mais largas. */
const VIEW_BOX = '-400 0 2900 900';
/** O meio de cada janela: três de cada lado da porta, e mais uma para as telas muito largas. */
const WINDOWS = [-190, 90, 370, 710, 1390, 1730, 2010, 2290];
const arch = (x: number) => `M${x - 78} 336V138C${x - 78} 92 ${x - 42} 58 ${x} 34C${x + 42} 58 ${x + 78} 92 ${x + 78} 138V336z`;
const DOORWAY = 'M948 388V172C948 118 992 80 1050 60C1108 80 1152 118 1152 172V388z';

const STOPS: Record<string, readonly (readonly [offset: number, color: string, opacity?: number])[]> = {
  parede: [[0, '#4a3e31'], [0.4, '#8a7760'], [0.72, '#9c886c'], [1, '#6b5944']],
  lambri: [[0, '#5a3d27'], [1, '#2a1a10']],
  ceu: [[0, '#c9dadb'], [0.5, '#f1ecd8'], [0.78, '#f8deae'], [1, '#e9c793']],
  corredor: [[0, '#fff6de'], [0.5, '#ffd58c'], [1, '#a9622a']],
  folha: [[0, '#4a2f1b'], [1, '#2a190e']],
  chao: [[0, '#33261b'], [1, '#0b0806']],
  raio: [[0, '#fff6dc', 0.75], [0.6, '#ffe9bb', 0.34], [1, '#ffe2a8', 0.06]],
  rastro: [[0, '#ffdf9f', 0.85], [1, '#ffcf7c', 0]],
};

/** Um lado da porta do salão, com as almofadas e a argola. */
function Leaf({ side }: Readonly<{ side: 'left' | 'right' }>) {
  const left = side === 'left';
  const panels = left ? 'M966 372V290H1036V372zM966 272V180C970 142 1002 112 1036 96V272z' : 'M1134 372V290H1064V372zM1134 272V180C1130 142 1098 112 1064 96V272z';
  return (
    <g className={cx(styles.leaf, left ? styles.leafLeft : styles.leafRight)}>
      <path d={left ? 'M948 388V172C948 118 992 80 1050 60V388z' : 'M1152 388V172C1152 118 1108 80 1050 60V388z'} fill="url(#salao-folha)" />
      <path d={panels} fill="none" stroke="#1a0f08" strokeWidth="6" />
      <path d={panels} fill="none" stroke="#7b5431" strokeWidth="1.5" />
      <circle cx={left ? 1040 : 1060} cy="238" r="7" fill="none" stroke="#c29a4e" strokeWidth="3.5" />
    </g>
  );
}

/** O salão do café de manhã: as janelas altas com as colinas lá fora e, no meio, a porta que todos olham. */
export function BreakfastHall({ door, line }: Readonly<{ door: DoorMove; line: string }>) {
  return (
    <svg className={styles.hall} viewBox={VIEW_BOX} preserveAspectRatio="xMidYMax slice">
      <defs>
        {Object.entries(STOPS).map(([id, stops]) => (
          <linearGradient key={id} id={`salao-${id}`} x2="0" y2="1">
            {stops.map(([offset, color, opacity = 1]) => (
              <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
            ))}
          </linearGradient>
        ))}
        <clipPath id="salao-vidros">
          <path d={WINDOWS.map(arch).join('')} />
        </clipPath>
        <clipPath id="salao-vao">
          <path d={DOORWAY} />
        </clipPath>
      </defs>

      <rect x="-400" width="2900" height="520" fill="url(#salao-parede)" />

      {/* as janelas: a mesma paisagem passa por trás de todas */}
      <path d={WINDOWS.map(arch).join('')} fill="none" stroke="#1b120c" strokeWidth="26" />
      <g clipPath="url(#salao-vidros)">
        <rect x="-400" width="2900" height="340" fill="url(#salao-ceu)" />
        <circle cx="710" cy="196" r="34" fill="#fffbee" />
        <circle cx="710" cy="196" r="120" fill="#fff6d8" opacity="0.5" />
        <path d="M-400 246C-260 196-150 232-40 214C90 190 200 246 330 222C470 196 560 246 720 236C900 226 1180 250 1330 214C1470 184 1590 246 1730 226C1880 200 1990 244 2120 216C2260 190 2380 232 2500 216V340H-400z" fill="#9fb1a6" />
        <path d="M-400 284C-240 250-120 292 20 270C170 246 280 292 430 272C560 256 640 288 760 284C960 274 1200 292 1350 268C1500 244 1620 290 1760 272C1900 250 2040 292 2190 268C2320 250 2410 280 2500 270V340H-400z" fill="#6f8573" />
        <path d="M-400 318C-100 296 200 322 500 306S1000 318 1300 304S1900 322 2500 300V340H-400z" fill="#46584a" />
      </g>
      <path d={WINDOWS.map((x) => `M${x} 34V336M${x - 78} 150H${x + 78}M${x - 78} 212H${x + 78}M${x - 78} 274H${x + 78}`).join('')} stroke="#1b120c" strokeWidth="6" />
      <path d={WINDOWS.map(arch).join('')} fill="none" stroke="#a08a69" strokeWidth="5" />
      <path d={WINDOWS.map((x) => `M${x - 96} 336H${x + 96}V350H${x - 96}z`).join('')} fill="#8b7456" />

      {/* o lambri */}
      <path d="M-400 384H2500V520H-400z" fill="url(#salao-lambri)" />
      <path d="M-400 384H2500" stroke="#8b6a42" strokeWidth="5" />
      <path d={Array.from({ length: 30 }, (_, i) => `M${-390 + i * 97} 404h77v92h-77z`).join('')} fill="none" stroke="#160d07" strokeWidth="5" />

      <rect x="-400" y="500" width="2900" height="400" fill="url(#salao-chao)" />

      {/* a porta: o corredor aceso lá dentro e o patamar */}
      <path d={DOORWAY} fill="url(#salao-corredor)" />
      <path d="M948 388L1006 340H1094L1152 388z" fill="#8d5426" opacity="0.8" />
      <path d="M1006 340V196C1006 160 1094 160 1094 196V340z" fill="#fffaf0" opacity="0.85" />
      <g key={line} className={styles[door]}>
        <g clipPath="url(#salao-vao)">
          <Leaf side="left" />
          <Leaf side="right" />
        </g>
        <path className={styles.spill} d="M948 388h204l240 512H708z" fill="url(#salao-rastro)" />
      </g>
      <path d={DOORWAY} fill="none" stroke="#1b120c" strokeWidth="30" />
      <path d={DOORWAY} fill="none" stroke="#94795a" strokeWidth="18" />
      <path d="M904 388h292v20H904z" fill="#8d7556" />
      <path d="M872 408h356v20H872z" fill="#6f5a42" />
      <path d="M838 428h424v22H838z" fill="#54422f" />

      <g className={styles.beams}>
        {WINDOWS.map((x) => (
          <path key={x} d={`M${x - 74} 120L${x} 44L${x + 74} 120V330L${x + 330} 900H${x + 90}L${x - 74} 330z`} fill="url(#salao-raio)" />
        ))}
      </g>
    </svg>
  );
}
