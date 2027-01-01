import styles from './Arrival.module.css';

/** O quadro vai além do que aparece: numa janela baixa, a imagem fica mais larga sem cortar o castelo. */
const VIEW_BOX = '-400 0 2900 900';

/** Ameias: dentes de 30 com vãos de 24, sobre a linha `y`. */
function battlements(from: number, to: number, y: number): string {
  const teeth = Math.round((to - from + 24) / 54);
  const step = (to - from + 24) / teeth;
  return Array.from({ length: teeth }, (_, i) => `M${from + i * step} ${y + 1}v-26h${step - 24}v26z`).join('');
}

/** Um pinheiro: três saias, da ponta para o chão. */
const pine = (x: number, base: number, height: number): string =>
  [0.45, 0.72, 1].map((part, i) => `M${x} ${base - height * (1 - i * 0.22)}l${height * 0.2 * part} ${height * 0.36}h${-height * 0.4 * part}z`).join('') + `M${x - 4} ${base - height * 0.3}h8V${base}h-8z`;

const PINES = [
  [-360, 240], [-290, 320], [-200, 260], [-120, 300], [-40, 220], [40, 330], [120, 260], [205, 300], [300, 210], [372, 250], [455, 170],
  [1640, 180], [1722, 250], [1800, 215], [1885, 310], [1970, 270], [2060, 340], [2140, 230], [2220, 300], [2310, 260], [2390, 320], [2470, 240],
]
  .map(([x, height]) => pine(x, 706, height))
  .join('');

const STARS = [
  [-330, 60], [-210, 130], [-90, 50], [90, 70], [210, 150], [330, 60], [470, 120], [560, 40], [830, 60], [900, 130], [1180, 40], [1560, 90], [1650, 40], [1740, 150], [1850, 70], [1960, 140], [2050, 50], [2200, 110], [2340, 60],
];

/** Janelas acesas: arcos pequenos [x, y]. */
const WINDOWS = [[850, 336], [1250, 336], [760, 262], [1340, 262], [760, 400], [1340, 400], [645, 230], [1455, 230]];
const windowPath = (x: number, y: number) => `M${x - 10} ${y + 34}v-30a10 10 0 0 1 20 0v30z`;

/** Uma bandeira no alto de cada torre da frente. */
const Pennant = ({ x, y }: Readonly<{ x: number; y: number }>) => (
  <>
    <path d={`M${x - 2} ${y}v-44h4v44z`} fill="#120b08" />
    <path className={styles.pennant} d={`M${x + 2} ${y - 44}c16-7 26 6 48-1c-8 5-14 9-16 13c-12 5-20-2-32 2z`} fill="#8c2430" />
  </>
);

/** Um lado do portal: a folha da porta, com as tábuas e os ferros. */
function Leaf({ side }: Readonly<{ side: 'left' | 'right' }>) {
  const left = side === 'left';
  return (
    <g className={left ? styles.leafLeft : styles.leafRight}>
      <path d={left ? 'M935 640V415A115 115 0 0 1 1050 300V640z' : 'M1165 640V415A115 115 0 0 0 1050 300V640z'} fill="#33200f" />
      <path d={left ? 'M964 640V338M993 640V315M1022 640V303' : 'M1136 640V338M1107 640V315M1078 640V303'} stroke="#1a0f08" strokeWidth="3" />
      <path d={left ? 'M935 420H1050M935 580H1050' : 'M1165 420H1050M1165 580H1050'} stroke="#0f0906" strokeWidth="12" />
      <circle cx={left ? 1034 : 1066} cy="505" r="8" fill="none" stroke="#a5813f" strokeWidth="4" />
    </g>
  );
}

function Torch({ x }: Readonly<{ x: number }>) {
  return (
    <g>
      <circle className={styles.torchGlow} cx={x} cy="452" r="170" fill="url(#castelo-tocha)" />
      <path d={`M${x - 9} 478h18l-5 62h-8z`} fill="#0d0806" />
      <path className={styles.flame} d={`M${x} 416c17 24 19 34 19 45a19 19 0 0 1-38 0c0-13 8-18 19-45z`} fill="#f0a23c" />
      <path className={styles.flame} d={`M${x} 440c9 13 10 18 10 25a10 10 0 0 1-20 0c0-8 5-12 10-25z`} fill="#ffe3a0" />
    </g>
  );
}

const STOPS: Record<string, readonly (readonly [offset: number, color: string, opacity?: number])[]> = {
  ceu: [[0, '#191015'], [0.3, '#3d2024'], [0.55, '#7c432b'], [0.74, '#c07a3a'], [1, '#e8b66b']],
  torre: [[0, '#120c09'], [0.5, '#251911'], [0.86, '#49331f'], [1, '#2a1c13']],
  telhado: [[0, '#0c0807'], [0.6, '#1c1210'], [1, '#3a2723']],
  corpo: [[0, '#1a110d'], [1, '#2f1f14']],
  fachada: [[0, '#251810'], [1, '#4a301d']],
  patio: [[0, '#2b1b12'], [0.35, '#150e09'], [1, '#0b0806']],
  feixe: [[0, '#ffc868', 0.75], [1, '#ffc868', 0]],
};
/** Os degradês deitados (o volume das torres e dos telhados). */
const SIDEWAYS = ['torre', 'telhado'];

const GLOWS: typeof STOPS = {
  lua: [[0, '#f6e8c4', 0.55], [0.35, '#e2bd8c', 0.18], [1, '#e2bd8c', 0]],
  poente: [[0, '#ffd48a', 0.75], [0.5, '#e79a4c', 0.3], [1, '#e79a4c', 0]],
  tocha: [[0, '#ffc05c', 0.62], [0.4, '#e08a35', 0.24], [1, '#e08a35', 0]],
  salao: [[0, '#fff1c9'], [0.55, '#f0b255'], [1, '#a85c24']],
  nevoa: [[0, '#e0bd92', 0.5], [1, '#e0bd92', 0]],
};

const stopsOf = (stops: (typeof STOPS)[string]) => stops.map(([offset, color, opacity = 1]) => <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />);

/** O castelo ao anoitecer, visto da entrada. As portas, as janelas e a luz mudam por CSS, conforme a cena. */
export function Castle() {
  return (
    <svg className={styles.castle} viewBox={VIEW_BOX} preserveAspectRatio="xMidYMax slice">
      <defs>
        {Object.entries(STOPS).map(([id, stops]) => (
          <linearGradient key={id} id={`castelo-${id}`} {...(SIDEWAYS.includes(id) ? {} : { x2: '0', y2: '1' })}>
            {stopsOf(stops)}
          </linearGradient>
        ))}
        {Object.entries(GLOWS).map(([id, stops]) => (
          <radialGradient key={id} id={`castelo-${id}`}>
            {stopsOf(stops)}
          </radialGradient>
        ))}
      </defs>

      <rect x="-400" width="2900" height="900" fill="url(#castelo-ceu)" />
      {STARS.map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r="2" fill="#f6e8c4" opacity="0.6" />
      ))}
      <circle cx="1560" cy="150" r="250" fill="url(#castelo-lua)" />
      <circle cx="1560" cy="150" r="50" fill="#f3e4bf" />
      <path d="M1360 178c70-26 130-8 190-14s120-20 210 2c-70 16-140 14-200 22s-140 12-200-10z" fill="#5a2f27" opacity="0.75" />
      <path d="M150 210c120-30 230-6 330-16s170-14 250 6c-120 22-220 16-320 26s-200 10-260-16z" fill="#2a171b" opacity="0.55" />
      <path d="M-320 290c140-26 230-4 330-12s170-12 260 8c-120 20-210 14-320 24s-200 6-270-20z" fill="#4a2624" opacity="0.5" />
      <path d="M1700 268c110-26 210-6 300-12s250-10 340 8c-110 18-290 14-390 22s-190 6-250-18z" fill="#4a2624" opacity="0.55" />
      <ellipse cx="1050" cy="610" rx="1150" ry="330" fill="url(#castelo-poente)" />

      {/* as serras, da mais distante (e clara) à mais próxima */}
      <path d="M-400 500C-260 440-140 470 0 455C150 430 270 470 390 430C520 390 640 470 760 480H1340C1480 450 1590 380 1750 425C1890 465 1990 430 2100 465C2240 440 2370 470 2500 450V760H-400z" fill="#a0643a" />
      <path d="M-400 560C-250 520-120 560 20 530C170 500 300 550 450 510C600 480 700 560 800 570H1300C1420 540 1540 470 1690 520C1840 565 1960 510 2100 545C2250 510 2380 560 2500 530V780H-400z" fill="#6a3d28" />
      <path d="M-400 640C-200 600-60 640 90 610C240 580 380 630 520 600C660 580 740 630 820 640H1280C1400 610 1560 580 1700 615C1850 650 1990 600 2120 630C2260 600 2390 640 2500 615V800H-400z" fill="#3a221a" />
      <path d={PINES} fill="#170e0b" />

      {/* as torres de trás */}
      <path d="M592 150h106v540H592zM1402 150h106v540h-106z" fill="url(#castelo-torre)" />
      <path d="M576 152L645 14l69 138zM1386 152l69-138 69 138z" fill="url(#castelo-telhado)" />
      {/* o corpo do castelo */}
      <path d={`M660 232h780v460H660z${battlements(660, 1440, 232)}`} fill="url(#castelo-corpo)" />
      {/* as torres da frente */}
      <path d="M700 192h120v500H700z" fill="url(#castelo-torre)" />
      <path d="M1280 192h120v500h-120z" fill="url(#castelo-torre)" />
      <path d="M690 178h140v24H690zM1270 178h140v24h-140z" fill="#150d0a" />
      <path d="M692 180L760 74l68 106z" fill="url(#castelo-telhado)" />
      <path d="M1272 180l68-106 68 106z" fill="url(#castelo-telhado)" />
      <Pennant x={760} y={78} />
      <Pennant x={1340} y={78} />
      {/* a entrada, com a empena em degraus */}
      <path d="M880 692V262h34v-38h34v-38h34v-38h34v-38h68v38h34v38h34v38h34v38h34v430z" fill="url(#castelo-fachada)" />
      <path d="M880 262h34v-38h34v-38h34v-38h34v-38h68v38h34v38h34v38h34v38h34" fill="none" stroke="#5f4128" strokeWidth="4" />
      <path d="M886 300h60M1150 300h64M886 372h34M1184 372h30M886 560h28M1190 560h24M886 610h28M1188 610h26" stroke="#1a100b" strokeWidth="3" opacity="0.5" />

      <g className={styles.lights}>
        <path d={WINDOWS.map(([x, y]) => windowPath(x, y)).join('')} />
        {/* a rosácea, com a estrela da mesa redonda */}
        <circle cx="1050" cy="212" r="40" />
      </g>
      <path d="M1050 172l9 27 26-15-15 26 27 9-27 9 15 26-26-15-9 27-9-27-26 15 15-26-27-9 27-9-15-26 26 15z" fill="#1a100b" transform="translate(0 -7)" />
      <circle cx="1050" cy="212" r="42" fill="none" stroke="#120b08" strokeWidth="9" />

      {/* o portal: o salão aceso por trás das portas */}
      <path d="M918 640V415A132 132 0 0 1 1182 415V640z" fill="#120b08" />
      <path d="M935 640V415A115 115 0 0 1 1165 415V640z" fill="url(#castelo-salao)" />
      <path d="M935 640L1008 586H1092L1165 640z" fill="#8f4a1d" />
      <path d="M1008 586V452A42 42 0 0 1 1092 452V586z" fill="#fff3d2" />
      <path d="M935 640V415A115 115 0 0 1 1165 415V640L1130 614V436A80 80 0 0 0 970 436V614z" fill="#8a4a1f" opacity="0.45" />
      <Leaf side="left" />
      <Leaf side="right" />
      <Torch x={866} />
      <Torch x={1234} />

      <path d="M-400 690C400 668 700 672 900 676H1200C1400 672 1700 668 2500 690V900H-400z" fill="url(#castelo-patio)" />
      <path d="M905 640h290v18H905z" fill="#5a3f28" />
      <path d="M880 658h340v18H880z" fill="#493220" />
      <path d="M852 676h396v18H852z" fill="#39271a" />
      <path d="M822 694h456v18H822z" fill="#2a1c13" />
      <path className={styles.beam} d="M935 640h230l330 260H605z" fill="url(#castelo-feixe)" />

      <ellipse className={styles.mist} cx="420" cy="690" rx="860" ry="84" fill="url(#castelo-nevoa)" />
      <ellipse className={styles.mistBack} cx="1760" cy="664" rx="900" ry="76" fill="url(#castelo-nevoa)" />
    </svg>
  );
}

/** Metade do portão de ferro, em primeiro plano. */
function Gate({ side }: Readonly<{ side: 'left' | 'right' }>) {
  const left = side === 'left';
  return (
    <svg className={left ? styles.gateLeft : styles.gateRight} viewBox="0 0 1450 900" preserveAspectRatio={left ? 'xMaxYMax slice' : 'xMinYMax slice'}>
      <path d={bars(left)} fill="#060404" />
      <path d="M0 330h1450v16H0zM0 384h1450v10H0zM0 800h1450v18H0z" fill="#060404" />
    </svg>
  );
}

/** As barras, em arco: mais altas no meio, onde as duas folhas se encontram. */
function bars(left: boolean): string {
  return Array.from({ length: 19 }, (_, i) => {
    const fromMiddle = 30 + i * 76;
    const x = left ? 1450 - fromMiddle : fromMiddle;
    const top = 90 + i * i * 1.1;
    return `M${x - 7} 900V${top}h14V900zM${x} ${top - 46}l15 40-15 14-15-14z`;
  }).join('');
}

/** O portão se abre uma vez, quando a cena começa. */
export function Gates() {
  return (
    <div className={styles.gates}>
      <Gate side="left" />
      <Gate side="right" />
    </div>
  );
}
