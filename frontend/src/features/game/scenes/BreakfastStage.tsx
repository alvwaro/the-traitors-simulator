import { useMemo, useState, type CSSProperties } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import type { Player, SimulationEventRecord } from '../../../domain/models';
import { arrivalsIn, isMorningNews } from '../../../domain/scenes';
import { cx } from '../../../lib/cx';
import { useGame } from '../context/GameContext';
import { Presenter } from '../host/Presenter';
import styles from './Breakfast.module.css';
import { BreakfastHall, type DoorMove } from './BreakfastHall';
import { hallPlans, type Hall } from './hall';
import stage from './Stage.module.css';
import { FIRST_GUEST, MISSING, NEXT_GUEST } from './timing';

/** Sem ninguém para avançar, a fila anda mais depressa: segundos entre uma pessoa e outra. */
const HURRIED = 0.34;
/** O respiro depois que o último passou pela porta. */
const BREATH = 1.2;
/** Quem está à mesa pergunta por mais alguém: a porta fica aberta. */
const STILL_WAITING = /Mais alguém vem\?$/;

/** A porta em cada linha: abre para o grupo, espera por quem falta, fecha devagar. */
function doorFor(line: SimulationEventRecord): DoorMove {
  if (line.kind === 'HOST') return 'presenting';
  if (line.kind === 'MURDER') return 'closing';
  if (!arrivalsIn(line).length) return 'closed';
  return STILL_WAITING.test(line.text) ? 'waiting' : 'passing';
}

interface BreakfastStageProps {
  lines: readonly SimulationEventRecord[];
  told: readonly SimulationEventRecord[];
  /** A cena passa sozinha, de uma vez: todos entram em fila. */
  unattended?: boolean;
}

/**
 * A entrada no café: uma mesa comprida, todos do mesmo lado dela e a porta no alto. Os lugares se enchem das pontas
 * para o meio, e a cadeira do centro é sempre a última: enquanto está vazia, ninguém sabe se alguém ainda vem.
 */
export function BreakfastStage({ lines, told, unattended = false }: Readonly<BreakfastStageProps>) {
  const { playersById } = useGame();
  const guests = useMemo(() => lines.flatMap((line, at) => arrivalsIn(line).map((id, order) => ({ id, at, order }))), [lines]);
  const news = lines.find(isMorningNews);
  const missing = news?.kind === 'MURDER' ? playersById.get(news.playerIds[0]) : undefined;
  const people = guests.length + (missing ? 1 : 0);
  const plans = useMemo(() => hallPlans(people), [people]);

  const now = told.length - 1;
  const line = told[now];
  const known = told.some(isMorningNews);
  const waits = guests.map(({ order }, i) => (unattended ? FIRST_GUEST + i * HURRIED : FIRST_GUEST + order * NEXT_GUEST));
  const passed = unattended ? (waits.at(-1) ?? 0) : (waits[guests.findLastIndex((g) => g.at === now)] ?? 0);
  // Sem legenda, a notícia espera a fila passar; com ela, já é a linha de agora.
  const newsAt = unattended ? passed + BREATH : 0;
  // Quem a linha de agora mostra: aflito(a) de verdade, fingindo ou salvo(a) pelo escudo.
  const focus = arrivalsIn(line).length || line.kind === 'HOST' ? null : line.playerIds[0];
  const focusClass = line.kind === 'SECRET' && !known ? styles.feigning : styles.watching;

  return (
    <div
      className={cx(stage.picture, styles.scene, known && (missing ? styles.cold : styles.warm))}
      style={
        {
          '--wide': plans.wide.width,
          '--narrow': plans.narrow.width,
          '--wide-table': plans.wide.table,
          '--narrow-table': plans.narrow.table,
          '--shut': `${(newsAt || passed + BREATH - 0.3).toFixed(2)}s`,
          '--news': `${newsAt.toFixed(2)}s`,
          '--missing': `${(newsAt + MISSING).toFixed(2)}s`,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      <div className={styles.set}>
        <BreakfastHall door={unattended ? 'passing' : doorFor(line)} line={line.id} />
        {line.kind === 'HOST' && <Presenter className={styles.presenter} />}
        <Chairs plans={plans} />
        {guests.map(({ id, at }, i) => {
          const player = playersById.get(id);
          const focused = id === focus && focusClass;
          return player && at <= now ? (
            <Guest key={id} player={player} place={placeVars(plans, i)} wait={waits[i]} arriving={unattended || at === now} className={cx(focused, focus && !focused && !known && styles.aside)} />
          ) : null;
        })}
        {known && missing && (
          <div className={cx(styles.guest, styles.ghost)} style={placeVars(plans, people - 1)}>
            <Portrait name={missing.name} imageUrl={missing.imageUrl} size="xs" status="MURDERED" hideName eager />
          </div>
        )}
        <Table plans={plans} />
      </div>
      <div className={styles.mood} />
      <div className={styles.shade} />
    </div>
  );
}

interface GuestProps {
  player: Player;
  place: CSSProperties;
  /** Quando aparece à porta, em segundos. */
  wait: number;
  arriving: boolean;
  className?: string;
}

/**
 * Quem entrou. Só atravessa o salão quem chega na linha de agora: ao avançar (ou ao reabrir a tela), quem veio antes já
 * está no lugar.
 */
function Guest({ player, place, wait, arriving, className }: Readonly<GuestProps>) {
  const [walks] = useState(arriving);
  return (
    <div className={cx(styles.guest, walks && arriving && styles.walking, className)} style={{ ...place, '--wait': `${wait.toFixed(2)}s` } as CSSProperties}>
      <div className={styles.gait}>
        <Portrait name={player.name} imageUrl={player.imageUrl} size="xs" hideName eager />
      </div>
    </div>
  );
}

interface Plans {
  wide: Hall;
  narrow: Hall;
}

/** O lugar de cada um nos dois quadros; quem está de pé aparece um pouco menor, atrás de quem se sentou. */
function placeVars({ wide, narrow }: Plans, index: number): CSSProperties {
  const [a, b] = [wide.places[index], narrow.places[index]];
  return { '--x': a.x, '--y': a.y, '--row': a.row, '--nx': b.x, '--ny': b.y, '--nrow': b.row } as CSSProperties;
}

/** As cadeiras: só quem se senta à mesa tem a sua. */
function Chairs({ plans }: Readonly<{ plans: Plans }>) {
  const chairsIn = (hall: Hall, className: string) =>
    hall.places.map(({ x, y, row }) => (row === 0 ? <span key={`${className}${x}`} className={cx(styles.chair, className)} style={{ '--x': x, '--y': y } as CSSProperties} /> : null));
  return (
    <>
      {chairsIn(plans.wide, styles.onlyWide)}
      {chairsIn(plans.narrow, styles.onlyNarrow)}
    </>
  );
}

/** A mesa posta: a toalha, um prato para cada cadeira e as velas. Duas ladeiam a cadeira do centro. */
function Table({ plans }: Readonly<{ plans: Plans }>) {
  const settingFor = (hall: Hall, className: string) => {
    const seats = hall.places.filter((p) => p.row === 0).map((p) => p.x);
    const apart = Math.min(...seats.filter((x) => x > 0), hall.width / 0.78);
    const edge = Math.max(...seats.map(Math.abs));
    const candles = [-apart / 2, apart / 2, ...(edge > apart * 2.4 ? [apart * 0.5 - edge, edge - apart * 0.5] : [])];
    return (
      <div className={className}>
        {seats.map((x) => (
          <span key={x} className={styles.plate} style={{ '--x': x } as CSSProperties} />
        ))}
        {candles.map((x) => (
          <span key={x} className={styles.candle} style={{ '--x': x } as CSSProperties} />
        ))}
      </div>
    );
  };
  return (
    <div className={styles.table}>
      <div className={styles.cloth} />
      <div className={styles.drop} />
      {settingFor(plans.wide, styles.onlyWide)}
      {settingFor(plans.narrow, styles.onlyNarrow)}
    </div>
  );
}
