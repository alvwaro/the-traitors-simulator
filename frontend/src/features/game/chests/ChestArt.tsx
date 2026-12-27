/** Fechado, aberto com o escudo dentro ou aberto e vazio. */
export type ChestState = 'closed' | 'shield' | 'empty';

/** Como o baú aparece: fechado até a abertura; depois, com o escudo ou vazio. */
export function chestState(open: boolean, empty: boolean | undefined): ChestState {
  if (!open) return 'closed';
  return empty ? 'empty' : 'shield';
}

interface ChestArtProps {
  /** A cor do baú (hex). Fechados, os baús só diferem na cor: nenhuma pista do conteúdo. */
  color: string;
  state?: ChestState;
  /** Largura em px; a altura segue a proporção do desenho. */
  width?: number;
  /** Nome acessível (ex.: "Baú vinho, fechado"); sem ele, o desenho é decorativo. */
  label?: string;
  className?: string;
}

/** Proporção do desenho (o mesmo quadro aberto ou fechado: o baú fechado fica no meio dele). */
const VIEW = { width: 120, height: 112 };
/**
 * Acabamento champanhe, o mesmo em todos os baús: o contorno separa o baú do fundo escuro
 * qualquer que seja a cor, e a fechadura e o escudo ficam na mesma família.
 */
const TRIM = '#e8cf9a';
const TRIM_DARK = '#b38f55';
const INK = '#24151a';
const SHIELD_FILL = '#f4e7c9';
const STROKE = 2.5;

/** Mistura a cor com outra (0 = a própria cor, 1 = a outra). */
function mix(hex: string, other: string, amount: number): string {
  const parse = (h: string) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
  const a = parse(hex);
  const b = parse(other);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
}

/** Fechadura: placa champanhe com o buraco da chave. */
function Lock({ top, height, line }: Readonly<{ top: number; height: number; line: string }>) {
  const keyhole = top + height / 2 - 2;
  return (
    <g>
      <rect x="51" y={top} width="18" height={height} rx="3" fill={line} />
      <circle cx="60" cy={keyhole} r="2.6" fill={INK} />
      <rect x="58.9" y={keyhole + 1} width="2.2" height="5.5" rx="1.1" fill={INK} />
    </g>
  );
}

/** O friso entre a tampa e o corpo: um pouco mais largo que o baú, num tom mais escuro. */
function Rim({ top, color, line }: Readonly<{ top: number; color: string; line: string }>) {
  return <rect x="10" y={top} width="100" height="8" rx="2" fill={mix(color, '#000000', 0.25)} stroke={line} strokeWidth={STROKE} strokeLinejoin="round" />;
}

/** A frente do baú: o corpo na cor, duas cintas no mesmo tom (um pouco mais escuro) e o contorno. */
function Body({ top, color, line }: Readonly<{ top: number; color: string; line: string }>) {
  const body = `M14 ${top} H106 V88 Q106 96 98 96 H22 Q14 96 14 88 Z`;
  return (
    <g>
      <path d={body} fill={color} />
      <rect x="30" y={top} width="7" height={96 - top} fill={mix(color, '#000000', 0.2)} />
      <rect x="83" y={top} width="7" height={96 - top} fill={mix(color, '#000000', 0.2)} />
      <path d={body} fill="none" stroke={line} strokeWidth={STROKE} strokeLinejoin="round" />
    </g>
  );
}

/** Tampa fechada: o topo num arco suave, com as cintas continuando por cima dela. */
const LID = 'M14 50 V36 C14 27 20 22 30 20.5 C50 17.5 70 17.5 90 20.5 C100 22 106 27 106 36 V50 Z';
/** Tampa aberta para trás: aparece o lado de dentro, num tom mais escuro. */
const OPEN_LID = 'M16 44 L19 12 C19.5 8 22 6 27 5.5 C49 3.5 71 3.5 93 5.5 C98 6 100.5 8 101 12 L104 44 Z';
/** O escudo que sai do baú e o filete de dentro dele. */
const SHIELD = 'M40 20 L60 11 L80 20 V36 C80 47 72 55 60 60 C48 55 40 47 40 36 Z';
const SHIELD_INNER = 'M47 24.5 L60 18.5 L73 24.5 V36 C73 43.5 68 49 60 52.5 C52 49 47 43.5 47 36 Z';
/** Aberto, o baú fica mais alto (a tampa sobe): desce um pouco para continuar no meio do quadro. */
const OPEN_OFFSET = 'translate(0 5)';

/**
 * Um dos Baús do Acaso, desenhado por código (SVG): formas lisas, só cores e contornos, sem degradê nem sombra.
 * Fechados, todos são iguais a não ser pela cor; abertos, mostram o escudo ou o vazio.
 * Serve para a tela e para a imagem dos baús.
 */
export function ChestArt({ color, state = 'closed', width = 92, label, className }: Readonly<ChestArtProps>) {
  const line = TRIM;
  const height = (width * VIEW.height) / VIEW.width;
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-chest-state={state}
    >
      {state === 'closed' ? (
        <>
          <path d={LID} fill={color} />
          <rect x="30" y="21" width="7" height="29" fill={mix(color, '#000000', 0.2)} />
          <rect x="83" y="21" width="7" height="29" fill={mix(color, '#000000', 0.2)} />
          <path d={LID} fill="none" stroke={line} strokeWidth={STROKE} strokeLinejoin="round" />
          <Body top={56} color={color} line={line} />
          <Rim top={48} color={color} line={line} />
          <Lock top={44} height={20} line={line} />
        </>
      ) : (
        <g transform={OPEN_OFFSET}>
          <path d={OPEN_LID} fill={mix(color, '#000000', 0.35)} stroke={line} strokeWidth={STROKE} strokeLinejoin="round" />
          <rect x="12" y="42" width="96" height="10" fill={mix(color, '#000000', 0.72)} stroke={line} strokeWidth={STROKE} strokeLinejoin="round" />
          {state === 'shield' && (
            <g>
              <path d={SHIELD} fill={SHIELD_FILL} stroke={line} strokeWidth={STROKE} strokeLinejoin="round" />
              <path d={SHIELD_INNER} fill="none" stroke={TRIM_DARK} strokeWidth="1.5" strokeLinejoin="round" />
            </g>
          )}
          <Body top={58} color={color} line={line} />
          <Rim top={50} color={color} line={line} />
          <Lock top={60} height={16} line={line} />
        </g>
      )}
    </svg>
  );
}
