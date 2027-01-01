import { isTruthOpening } from '@traitors/shared';
import { tellsBanishment } from '../../../domain/departures';
import type { Player, RoundTableRecord, SimulationEventRecord } from '../../../domain/models';
import { isTalk } from '../../../domain/events';
import { cx } from '../../../lib/cx';
import { OpenedChests } from '../chests/OpenedChests';
import { EventFeed } from './EventFeed';
import styles from './Auto.module.css';

/** A narração que abre cada etapa da reta final (ver SimulationEngine.endgame). */
const STAGE_START: readonly [kind: Stage['kind'], opens: (text: string) => boolean][] = [
  ['TABLE', (text) => text.startsWith('A última mesa redonda')],
  ['FIRE', (text) => text.startsWith('O Fogo da Verdade')],
  ['REVEAL', isTruthOpening],
];

interface Stage {
  kind: 'TABLE' | 'FIRE' | 'REVEAL';
  title: string;
  events: SimulationEventRecord[];
  /** Quem saiu nesta etapa. */
  outId?: string;
}

/** Separa a reta final em etapas, na ordem. O que se conversou depois de uma saída já é da etapa seguinte. */
function stagesOf(events: readonly SimulationEventRecord[]): { stages: Stage[]; loose: SimulationEventRecord[] } {
  const stages: Stage[] = [];
  let loose: SimulationEventRecord[] = [];
  let fires = 0;
  for (const e of events) {
    const kind = e.kind === 'NARRATION' ? STAGE_START.find(([, opens]) => opens(e.text))?.[0] : undefined;
    const current = stages.at(-1);
    if (kind) {
      if (kind === 'FIRE') fires++;
      const title = { TABLE: 'A última mesa redonda', FIRE: `O Fogo da Verdade · rodada ${fires}`, REVEAL: 'A revelação' }[kind];
      stages.push({ kind, title, events: [...loose, e] });
      loose = [];
    } else if (!current || (isTalk(e) && current.outId)) {
      loose.push(e);
    } else {
      current.events.push(e);
      if (tellsBanishment(e)) current.outId = e.playerIds[0];
    }
  }
  return { stages, loose };
}

/**
 * A reta final na ordem em que aconteceu, de cima para baixo: a última mesa redonda, cada rodada do Fogo da Verdade e a
 * revelação. Cada etapa conta a própria história até a saída. `foldPast`: as etapas anteriores ficam recolhidas, com
 * quem saiu no título (no modo Jogador, só a de agora fica aberta).
 */
export function EndgameFeed({
  events,
  rounds,
  playersById,
  foldPast = false,
}: Readonly<{ events: SimulationEventRecord[]; rounds: RoundTableRecord[]; playersById: Map<string, Player>; foldPast?: boolean }>) {
  const { stages, loose } = stagesOf(events);
  // A revelação vem junto da rodada que encerrou o jogo.
  const current = stages.length - (stages.at(-1)?.kind === 'REVEAL' ? 2 : 1);
  return (
    <>
      {stages.map((stage, index) => {
        const chests = stage.kind === 'REVEAL' ? [] : (rounds[index]?.chests ?? []);
        const out = stage.outId ? playersById.get(stage.outId)?.name : undefined;
        return (
          <details key={stage.title} open={!foldPast || index >= current} className={cx(styles.stage, stage.kind === 'FIRE' && styles.stageFire)}>
            <summary className={styles.stageTitle}>
              <span>
                {index + 1}. {stage.title}
              </span>
              {out && <span className={styles.stageOut}>Saiu: {out}</span>}
            </summary>
            <EventFeed events={stage.events} playersById={playersById} />
            {chests.length > 0 && <OpenedChests chests={chests} />}
          </details>
        );
      })}
      {loose.length > 0 && <EventFeed events={loose} playersById={playersById} />}
    </>
  );
}
