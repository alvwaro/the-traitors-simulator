import { blindfoldCue } from '@traitors/shared';
import { useMemo, type CSSProperties } from 'react';
import type { SimulationEventRecord } from '../../../domain/models';
import { cx } from '../../../lib/cx';
import { useGame } from '../context/GameContext';
import { seatedInFront } from './seats';
import stage from './Stage.module.css';
import styles from './Table.module.css';
import { TableSet } from './TableSet';

/** De olhos vendados? Vale a última linha que pôs ou tirou as vendas. */
const blindfolded = (told: readonly SimulationEventRecord[]) => told.map((e) => blindfoldCue(e.text)).findLast((cue) => cue !== null) === 'ON';

interface TableStageProps {
  told: readonly SimulationEventRecord[];
  ended: boolean;
}

/**
 * A mesa redonda na escolha dos Traidores. Quem assiste vê tudo: as vendas, a vela dando a volta na mesa e cada toque
 * no ombro. Quem joga está de venda: a tela escurece, e só o próprio ombro conta.
 */
export function TableStage({ told, ended }: Readonly<TableStageProps>) {
  const { state } = useGame();
  const me = state.player?.playerId;
  const cast = useMemo(() => seatedInFront(state.activePlayers, me), [state.activePlayers, me]);

  const line = told.at(-1)!;
  const dark = blindfolded(told);
  const blind = dark && !!me;
  const tap = line.kind === 'SECRET' ? line.playerIds[0] : null;
  const tapped = new Set(me ? [] : told.filter((e) => e.kind === 'SECRET').flatMap((e) => e.playerIds));

  return (
    <div
      className={cx(
        stage.picture,
        styles.scene,
        dark && styles.dark,
        blind && styles.blind,
        tap && styles.touch,
        blind && line.isPrivate && !tap && styles.heartbeat,
        // Na temporada manual, a cena para de vendas postas enquanto você escolhe: ainda não é o fim.
        ended && !dark && styles.over,
      )}
      style={{ '--step': told.length } as CSSProperties}
      data-view={blind ? 'vendado' : 'mesa'}
      aria-hidden="true"
    >
      <TableSet cast={cast} look={({ id }) => ({ className: cx(tapped.has(id) && styles.tapped, id === tap && styles.now), 'data-tapped': tapped.has(id) || undefined })}>
        {/* os passos: uma vela dando a volta na mesa */}
        <div className={styles.orbit}>
          <span />
        </div>
      </TableSet>
      {me && (
        <div className={styles.cloth}>
          <span />
          <span />
        </div>
      )}
      <div className={styles.shade} />
    </div>
  );
}
