import type { Act } from './acts';
import type { SimulationEventRecord } from './models';
import type { Scene } from './scenes';

interface Stop {
  /** Até onde a história já foi contada. Num ato, isso inclui o que ele mostra. */
  told: number;
  act?: Act;
}

/** Um passo da história, a partir do primeiro. */
export interface Beat extends Stop {
  step: number;
}

interface Pace {
  /** Modo drama: cada acontecimento é um passo. Sem ele, a história só para nos atos e nas linhas da cena. */
  everyLine: boolean;
  scene: Scene | null;
  acts: readonly Act[];
}

type Story = readonly SimulationEventRecord[];

/** O que ainda pode mudar o destino de alguém entre os votos e a saída (ver SimulationEngine.decide no backend). */
const STILL_DECIDING = /Baús do Acaso|Poder do Perdão/;

const lineByLine = (story: Story, acts: readonly Act[]): Stop[] =>
  story.flatMap((_, i): Stop[] => {
    const act = acts.find(({ from, to }) => i >= from && i < to);
    if (!act) return [{ told: i + 1 }];
    return i === act.from ? [{ told: act.to, act }] : [];
  });

/** Os baús e o perdão aparecem na narrativa: a saída espera quem ainda está lendo. */
const actByAct = (story: Story, acts: readonly Act[]): Stop[] =>
  acts.flatMap((act, i): Stop[] => {
    const sinceLast = story.slice(acts[i - 1]?.to ?? 0, act.from);
    const reading = act.kind === 'BANISHMENT' && sinceLast.some((e) => STILL_DECIDING.test(e.text));
    return [...(reading ? [{ told: act.from }] : []), { told: act.to, act }];
  });

/** Os passos da história de um momento (nenhum: ela aparece inteira). */
export function beatsOf(story: Story, { everyLine, scene, acts }: Pace): Beat[] {
  const sceneLines: Stop[] = scene ? story.slice(scene.from, scene.to).map((_, i) => ({ told: scene.from + i + 1 })) : [];
  const stops = everyLine ? lineByLine(story, acts) : [...actByAct(story, acts), ...sceneLines];
  // Depois do último ato, o que a história ainda tem (ou só a passagem para o resto da tela).
  if (stops.at(-1)?.act) stops.push({ told: story.length });
  return stops.map((stop, i) => ({ ...stop, step: i + 1 }));
}
