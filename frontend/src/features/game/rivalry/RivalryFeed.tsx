import { Portrait } from '../../../components/player/Portrait';
import type { RenderedEvent } from '../../../domain/events';
import { cx } from '../../../lib/cx';
import { Line } from '../auto/Line';
import styles from './Rivalry.module.css';
import { Versus } from './Versus';

/** O embate declarado: os dois nomes em que os votos da noite vão cair (quem vota em quem, ninguém conta). */
export function RivalryCard({ item }: Readonly<{ item: RenderedEvent }>) {
  return (
    <article className={styles.card}>
      <h4 className={styles.title}>Rivalidade Mortal</h4>
      <Versus players={item.players} strikes />
      <p className={styles.call}>
        <Line parts={item.parts} />
      </p>
    </article>
  );
}

type Side = 'left' | 'right' | null;

/** De que lado da mesa vem cada fala: uma de lá, outra de cá. Sem tom, é a mesa reagindo, e a próxima conversa recomeça. */
function sidesOf(items: readonly RenderedEvent[]): Side[] {
  const sides: Side[] = [];
  for (const { event } of items) {
    if (event.tone) sides.push(sides.at(-1) === 'left' ? 'right' : 'left');
    else sides.push(null);
  }
  return sides;
}

/** O bate-boca: quem ataca de um lado, quem responde do outro e, no meio, o que a mesa deixa transparecer. */
export function Clash({ items }: Readonly<{ items: readonly RenderedEvent[] }>) {
  const sides = sidesOf(items);
  return (
    <div className={styles.clash}>
      {items.map(({ event, players, parts }, i) => {
        const side = sides[i];
        const [speaker] = players;
        if (!side) {
          return (
            <p key={event.id} className={styles.table}>
              <Line parts={parts} />
            </p>
          );
        }
        return (
          <article key={event.id} className={cx(styles.said, side === 'left' ? styles.fromLeft : styles.fromRight)}>
            {speaker && <Portrait name={speaker.name} imageUrl={speaker.imageUrl} status={speaker.status} size="xs" hideName />}
            <p className={styles.quote}>
              <Line parts={parts} />
              {event.isPrivate && <span className={styles.aside}>Só você ouve.</span>}
            </p>
          </article>
        );
      })}
    </div>
  );
}
