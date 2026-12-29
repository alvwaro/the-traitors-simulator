import { Portrait } from '../../../components/player/Portrait';
import type { RenderedEvent } from '../../../domain/events';
import { splitSpeech } from '../../../domain/speech';
import { Line } from '../auto/Line';
import { speakerName, useHost } from './HostContext';
import styles from './Host.module.css';

/** Quem mais percebe uma fala que não é para o castelo inteiro. */
function secrecyOf({ event }: RenderedEvent): string | null {
  if (!event.isPrivate) return null;
  return event.phase === 'TRAITORS_MEETING' ? 'Só os Traidores ouvem' : 'Só você percebe';
}

/** O que quem apresenta disse, no meio da narrativa: a foto uma vez só e as linhas seguidas. */
export function HostSpeech({ items }: Readonly<{ items: readonly RenderedEvent[] }>) {
  const host = useHost();
  return (
    <article className={styles.speech}>
      {host && <Portrait name={host.name} imageUrl={host.imageUrl} size="sm" hideName />}
      <div className={styles.lines}>
        <p className={styles.speaker}>{speakerName(host)}</p>
        {items.map((item, i) => {
          const { action, speech } = splitSpeech(item.parts);
          const secrecy = secrecyOf(item);
          return (
            <div key={item.event.id} className={styles.line}>
              {secrecy && secrecy !== (i > 0 ? secrecyOf(items[i - 1]) : null) && <span className={styles.secrecy}>{secrecy}</span>}
              {action.length > 0 && (
                <p className={styles.action}>
                  <Line parts={action} />
                </p>
              )}
              {speech.length > 0 && (
                <p className={styles.quote}>
                  “<Line parts={speech} />”
                </p>
              )}
            </div>
          );
        })}
      </div>
    </article>
  );
}
