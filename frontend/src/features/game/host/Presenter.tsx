import { Portrait } from '../../../components/player/Portrait';
import { useHost } from './HostContext';

/** Quem apresenta, em cena: o retrato na moldura ou, sem foto, uma silhueta de capa e castiçal. */
export function Presenter({ className }: Readonly<{ className: string }>) {
  const host = useHost();
  if (!host) return null;
  return <div className={className}>{host.imageUrl ? <Portrait name={host.name} imageUrl={host.imageUrl} size="md" hideName eager /> : <Silhouette />}</div>;
}

/** Três velas num castiçal: [x, altura]. */
const CANDLES = [
  [168, 92],
  [184, 80],
  [200, 92],
];

function Silhouette() {
  return (
    <svg viewBox="0 0 220 340" style={{ display: 'block', width: '100%', overflow: 'visible' }}>
      <path
        d="M96 62C84 60 77 48 78 36C79 20 88 10 101 10C115 10 124 21 123 37C122 50 116 60 106 62L108 72L136 58L142 88C150 96 156 112 162 130L180 122L186 134L160 152C158 190 170 268 184 330C150 340 60 340 22 330C34 262 40 170 48 122C52 104 58 94 66 88L70 58L95 72Z"
        fill="#0c0706"
        stroke="#d9953f"
        strokeOpacity="0.5"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* o forro da capa e as dobras */}
      <path d="M102 92C92 160 84 250 80 334M108 92C120 160 132 250 142 332" fill="none" stroke="#7a1f2b" strokeOpacity="0.7" strokeWidth="3" />
      <path d="M66 110C58 180 50 260 44 330" fill="none" stroke="#d9953f" strokeOpacity="0.18" strokeWidth="2" />
      <path d="M184 150V104M168 104C168 118 200 118 200 104" fill="none" stroke="#c7a052" strokeWidth="4" strokeLinecap="round" />
      {CANDLES.map(([x, y]) => (
        <g key={x}>
          <path d={`M${x - 3} ${y}h6v14h-6z`} fill="#efe0bb" />
          <path d={`M${x} ${y - 18}c6 9 6 12 6 14a6 5 0 0 1-12 0c0-3 1-6 6-14z`} fill="#ffcf73" />
        </g>
      ))}
    </svg>
  );
}
