import styles from './Fire.module.css';

/** As pedras em pé, das pontas para o fundo: [x do meio, base, largura, altura, inclinação do topo]. */
const STONES = [
  [-330, 660, 150, 470, 26],
  [-120, 600, 126, 380, -20],
  [60, 560, 112, 330, 16],
  [226, 528, 96, 268, -14],
  [374, 506, 86, 232, 12],
  [1726, 506, 86, 226, -12],
  [1874, 528, 96, 274, 14],
  [2040, 560, 112, 322, -18],
  [2220, 600, 126, 388, 20],
  [2430, 660, 150, 462, -26],
  // As do fundo, atrás dos finalistas.
  [640, 486, 72, 168, 9],
  [800, 480, 64, 140, -8],
  [1300, 480, 64, 146, 8],
  [1460, 486, 72, 162, -9],
] as const;

const stone = ([x, base, width, height, lean]: (typeof STONES)[number]): string => {
  const w = width / 2;
  return `M${x - w} ${base}L${x - w * 0.9} ${base - height * 0.55}L${x - w * 0.66} ${base - height + Math.max(0, -lean)}Q${x} ${base - height - 16} ${x + w * 0.7} ${base - height + Math.max(0, lean)}L${x + w * 0.94} ${base - height * 0.5}L${x + w} ${base}z`;
};

const STARS = [
  [-340, 70], [-250, 170], [-150, 60], [-30, 130], [70, 40], [170, 190], [260, 90], [350, 30], [430, 160], [520, 70], [610, 130], [700, 40], [790, 100], [880, 180], [950, 50],
  [1160, 60], [1230, 150], [1320, 40], [1400, 110], [1500, 50], [1580, 170], [1660, 80], [1760, 30], [1850, 140], [1930, 60], [2030, 180], [2120, 50], [2230, 120], [2330, 40], [2440, 150],
] as const;

/** O círculo de pedras à noite, com o castelo longe. Só a fogueira ilumina: as pedras ganham a cor dela. */
export function StoneCircle() {
  return (
    <svg className={styles.glen} viewBox="-400 0 2900 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="fogo-noite" x2="0" y2="1">
          <stop offset="0" stopColor="#0a0c18" />
          <stop offset="0.55" stopColor="#1b1a2a" />
          <stop offset="1" stopColor="#4a2f2c" />
        </linearGradient>
        <linearGradient id="fogo-pedra" x2="0" y2="1">
          <stop offset="0" stopColor="#1a1716" />
          <stop offset="0.6" stopColor="#3b2e27" />
          <stop offset="1" stopColor="#6e4a31" />
        </linearGradient>
        <radialGradient id="fogo-chao" cy="0.35">
          <stop offset="0" stopColor="#7a4a26" />
          <stop offset="0.45" stopColor="#33221a" />
          <stop offset="1" stopColor="#0d0a09" />
        </radialGradient>
      </defs>
      <rect x="-400" width="2900" height="560" fill="url(#fogo-noite)" />
      {STARS.map(([cx, cy], i) => (
        <circle key={cx} cx={cx} cy={cy} r={i % 3 ? 1.8 : 2.8} fill="#e9e3f5" opacity={i % 2 ? 0.45 : 0.75} />
      ))}
      <path d="M-400 440C-240 380-90 420 60 392C220 364 380 430 560 402C740 376 900 424 1080 410C1260 396 1420 360 1600 392C1780 424 1960 372 2120 398C2260 420 2390 380 2500 400V560H-400z" fill="#15131c" />
      {/* o castelo, com uma janela acesa na torre */}
      <path d="M1016 404v-62h-8v-12h8v-44l17-26 17 26v30h26v-46h-7v-10h7v-34l19-32 19 32v34h7v10h-7v76h30v48z" fill="#0c0a11" />
      <path d="M1088 300v-12a6 6 0 0 1 12 0v12z" fill="#ffc863" />
      <path d="M-400 486C0 462 500 474 1050 470S2100 462 2500 486V900H-400z" fill="url(#fogo-chao)" />
      <path d={STONES.map(stone).join('')} fill="url(#fogo-pedra)" />
    </svg>
  );
}
