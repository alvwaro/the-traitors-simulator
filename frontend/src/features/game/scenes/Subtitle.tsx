import type { RenderedEvent } from '../../../domain/events';
import type { SceneKind } from '../../../domain/scenes';
import { cx } from '../../../lib/cx';
import { Line } from '../auto/Line';
import { useGame } from '../context/GameContext';
import { speakerName, useHost } from '../host/HostContext';
import { captionOf, type Cue } from './captions';
import styles from './Stage.module.css';

/** Uma linha que não é para o castelo inteiro: quem mais sabe dela. Traidores também sabem dos segredos dos outros. */
function secrecyOf({ event }: RenderedEvent, meId: string | null): string | null {
  if (event.kind !== 'SECRET' && !event.isPrivate) return null;
  if (!meId) return 'Só o público vê';
  return event.isPrivate || event.playerIds[0] === meId ? 'Só você percebe' : 'Em segredo';
}

/** A linha de agora, como legenda: o que se vê e, trecho a trecho, o que se diz. */
export function Subtitle({ kind, item }: Readonly<{ kind: SceneKind; item: RenderedEvent }>) {
  const host = useHost();
  const { state } = useGame();
  const { action, speech, role, unquoted } = captionOf(kind, item, host?.persona);
  const me = state.player;
  const secrecy = secrecyOf(item, me && !me.spectator ? me.playerId : null);
  return (
    <div className={cx(styles.line, item.event.kind === 'SECRET' && styles.tap, !speech.length && styles.alone, role && styles.truth, role === 'TRAITOR' && styles.traitor)}>
      {secrecy && <span className={styles.secrecy}>{secrecy}</span>}
      {speech.length > 0 && item.event.kind === 'HOST' && <p className={styles.speaker}>{speakerName(host)}</p>}
      {action.length > 0 && (
        <p className={styles.action}>
          <Cues cues={action} />
        </p>
      )}
      {speech.length > 0 && (
        <p className={styles.speech}>
          <Cues cues={speech} quoted={!unquoted} />
        </p>
      )}
    </div>
  );
}

function Cues({ cues, quoted }: Readonly<{ cues: readonly Cue[]; quoted?: boolean }>) {
  return cues.map(({ parts, at }, i) => (
    <span key={i} style={{ animationDelay: `${at.toFixed(2)}s` }}>
      {quoted && i === 0 && '“'}
      <Line parts={parts} />
      {quoted && i === cues.length - 1 && '”'}
    </span>
  ));
}
