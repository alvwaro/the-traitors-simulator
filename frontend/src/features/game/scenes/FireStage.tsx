import { roleTold, type RoleTold } from '@traitors/shared';
import { Fragment, useMemo, type CSSProperties } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import { DaggerIcon, ShieldIcon } from '../../../components/ui/Icons';
import type { SimulationEventRecord } from '../../../domain/models';
import { cx } from '../../../lib/cx';
import { useGame } from '../context/GameContext';
import { Presenter } from '../host/Presenter';
import { FlameColors, RingOfFire } from './Bonfire';
import { finalistSpots, type Spot } from './circle';
import styles from './Fire.module.css';
import stage from './Stage.module.css';
import { StoneCircle } from './StoneCircle';
import { HUSH } from './timing';

/** Onde ficam, depois de revelados, os que saíram na reta final: no alto, dos dois lados. */
const SHADOWS: readonly { wide: Spot; narrow: Spot }[] = [
  { wide: { x: -92, y: 27 }, narrow: { x: -39, y: 17 } },
  { wide: { x: 92, y: 27 }, narrow: { x: 39, y: 17 } },
  { wide: { x: -72, y: 21 }, narrow: { x: -24, y: 13 } },
  { wide: { x: 72, y: 21 }, narrow: { x: 24, y: 13 } },
];

const FLAME = { AMBER: 'amber', GOLD: 'gold', TRAITOR: 'red', FAITHFUL: 'green' } as const;

interface Unmasking extends RoleTold {
  id: string;
  /** A linha da cena em que o papel é dito. */
  at: number;
}

interface FireStageProps {
  lines: readonly SimulationEventRecord[];
  told: readonly SimulationEventRecord[];
}

/**
 * A revelação final: os que restaram, o círculo de fogo no chão e a fogueira que responde. Um de cada vez se adianta, o
 * fogo se encolhe e volta na cor do papel: verde para Fiel, vermelho para Traidor(a). Depois, a fumaça traz os banidos
 * da reta final, que saíram sem dizer quem eram.
 */
export function FireStage({ lines, told }: Readonly<FireStageProps>) {
  const { playersById } = useGame();
  const unmaskings = useMemo(
    () =>
      lines.flatMap((line, at): Unmasking[] => {
        const unmasked = roleTold(line.text);
        return unmasked ? [{ ...unmasked, id: line.playerIds[0], at }] : [];
      }),
    [lines],
  );
  const finalists = unmaskings.filter((u) => u.finalist);
  const shadows = unmaskings.filter((u) => !u.finalist);
  const arc = useMemo(() => finalistSpots(finalists.length), [finalists.length]);

  const now = told.length - 1;
  const line = told[now];
  const current = unmaskings.find(({ at }) => at === now);
  const last = unmaskings.findLast(({ at }) => at < now);
  const over = now > (unmaskings.at(-1)?.at ?? lines.length);
  const traitorsWin = finalists.some(({ role }) => role === 'TRAITOR');
  // O fogo muda de cor a cada papel e, no fim, fica da cor de quem venceu.
  let flame: string = FLAME.AMBER;
  if (over) flame = traitorsWin ? FLAME.TRAITOR : FLAME.GOLD;
  else if (current) flame = FLAME[current.role];
  const ember = last && (current || over) ? FLAME[last.role] : FLAME.AMBER;
  let beat = '';
  if (now === 0) beat = styles.lighting;
  else if (current) beat = styles.turning;
  else if (over) beat = cx(styles.turning, styles.outcome);
  // O fogo recomeça o seu movimento a cada papel, e uma última vez quando tudo foi dito.
  const blaze = current?.at ?? over;
  // No fim já não há suspense: a cor de quem venceu vem quase junto.
  let hush = over ? 0.5 : 0;
  if (current) hush = HUSH;

  const person = ({ id, role, at }: Unmasking, place: CSSProperties, shadow: boolean) => {
    const player = playersById.get(id);
    if (!player || (shadow && at > now)) return null;
    const turn = at === now;
    return (
      <div
        key={id}
        className={cx(
          styles.person,
          shadow && styles.shadow,
          turn && styles.turn,
          current && !turn && styles.aside,
          at <= now && (role === 'TRAITOR' ? styles.traitor : styles.faithful),
          over && traitorsWin && role !== 'TRAITOR' && styles.fooled,
        )}
        data-role={at <= now ? role : undefined}
        style={place}
      >
        <Portrait name={player.name} imageUrl={player.imageUrl} size="xs" hideName eager />
        {at <= now && <span className={styles.seal}>{role === 'TRAITOR' ? <DaggerIcon size={24} /> : <ShieldIcon size={24} />}</span>}
      </div>
    );
  };

  return (
    <div
      className={cx(stage.picture, styles.scene, beat)}
      data-flame={flame}
      data-ember={ember}
      style={{ '--hush': `${hush}s`, '--wide': arc.wide.width, '--narrow': arc.narrow.width } as CSSProperties}
      aria-hidden="true"
    >
      <StoneCircle />
      <FlameColors />
      {line.kind === 'HOST' && <Presenter className={styles.presenter} />}
      <Fragment key={`fogo:${blaze}`}>
        <div className={styles.tint} />
        <div className={styles.glow} />
        <RingOfFire />
      </Fragment>
      {finalists.map((u, i) => person(u, spotVars(arc.wide.spots[i], arc.narrow.spots[i]), false))}
      {shadows.map((u, i) => person(u, spotVars(SHADOWS[i % SHADOWS.length].wide, SHADOWS[i % SHADOWS.length].narrow), true))}
      <div className={styles.shade} />
    </div>
  );
}

const spotVars = (wide: Spot, narrow: Spot) => ({ '--x': wide.x, '--y': wide.y, '--nx': narrow.x, '--ny': narrow.y }) as CSSProperties;
