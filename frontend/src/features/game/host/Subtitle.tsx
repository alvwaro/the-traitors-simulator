import type { HostPersona } from '../../../domain/enums';
import type { RenderedEvent } from '../../../domain/events';
import type { ConversationPart } from '../../../domain/phrases';
import { sentencesOf, splitSpeech } from '../../../domain/speech';
import { cx } from '../../../lib/cx';
import { Line } from '../auto/Line';
import { useGame } from '../context/GameContext';
import { speakerName, useHost } from './HostContext';
import styles from './Stage.module.css';

/** O silêncio entre uma frase e outra, em segundos: o humor seco vive das pausas. */
const PAUSE: Record<HostPersona, number> = { THEATRICAL: 0.3, DEADPAN: 0.7 };
/** Tempo por letra: as frases entram um pouco antes de a leitura chegar nelas. */
const PER_LETTER = 0.02;

const lettersOf = (parts: readonly ConversationPart[]) => parts.reduce((n, p) => n + (p.kind === 'text' ? p.text : p.player.name).length, 0);

/** Quando cada frase entra, contando o que vem antes. */
function timed(sentences: ConversationPart[][], start: number, pause: number): { parts: ConversationPart[]; at: number }[] {
  let at = start;
  return sentences.map((parts) => {
    const cue = { parts, at };
    at += lettersOf(parts) * PER_LETTER + pause;
    return cue;
  });
}

/** Uma linha que não é para o castelo inteiro: quem mais sabe dela. */
function secrecyOf({ event }: RenderedEvent, playing: boolean): string | null {
  if (event.kind !== 'SECRET' && !event.isPrivate) return null;
  return playing ? 'Só você percebe' : 'Só o público vê';
}

/** A fala de agora, como legenda: a marcação de cena e, frase a frase, o que se diz. */
export function Subtitle({ item }: Readonly<{ item: RenderedEvent }>) {
  const host = useHost();
  const { state } = useGame();
  const { action, speech } = splitSpeech(item.parts);
  const pause = PAUSE[host?.persona ?? 'THEATRICAL'];
  const secrecy = secrecyOf(item, !!state.player);
  const sentences = timed(sentencesOf(speech), action.length ? lettersOf(action) * PER_LETTER + pause : 0, pause);
  return (
    <div className={cx(styles.line, item.event.kind === 'SECRET' && styles.tap, !speech.length && styles.alone)}>
      {secrecy && <span className={styles.secrecy}>{secrecy}</span>}
      {speech.length > 0 && <p className={styles.speaker}>{speakerName(host)}</p>}
      {action.length > 0 && (
        <p className={styles.action}>
          <Line parts={action} />
        </p>
      )}
      {speech.length > 0 && (
        <p className={styles.speech}>
          {sentences.map(({ parts, at }, i) => (
            <span key={at} style={{ animationDelay: `${at.toFixed(2)}s` }}>
              {i === 0 ? '“' : ' '}
              <Line parts={parts} />
              {i === sentences.length - 1 && '”'}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
