import { useEffect, useMemo, useRef } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import { Button } from '../../../components/ui/Button';
import { DaggerIcon, ShieldIcon } from '../../../components/ui/Icons';
import { Modal } from '../../../components/ui/Modal';
import type { PlayerRole } from '../../../domain/enums';
import { renderEvent } from '../../../domain/events';
import type { Player, SimulationEventRecord } from '../../../domain/models';
import { useSequence } from '../../../hooks/useSequence';
import { cx } from '../../../lib/cx';
import { Line } from '../auto/Line';
import { FormerRole } from '../components/EliminationReveal';
import { useGame } from '../context/GameContext';
import styles from './Banishment.module.css';
import { CALLED, LAST_WORDS, SUSPENSE, TRUTH } from './timing';

/** Quem a mesa baniu. */
export interface Banishment {
  player: Player;
  /** O que a mesa fica sabendo; null: saiu sem revelar o papel. */
  role: PlayerRole | null;
  lastWords?: SimulationEventRecord;
}

type Moment = 'CALLED' | 'LAST_WORDS' | 'SUSPENSE' | 'TRUTH';

const SECONDS: Record<Moment, number> = { CALLED, LAST_WORDS, SUSPENSE, TRUTH };
const TONE: Record<PlayerRole, string> = { TRAITOR: styles.traitor, FAITHFUL: styles.faithful };

/** As palavras de um Fiel não são as de um(a) Traidor(a): antes do papel, só se conta para quem a mesa olhou. */
const LOOK = 'Nas últimas palavras, {user} faz a mesa inteira olhar para {user1}.';

/**
 * A saída de quem a mesa baniu: tudo escurece, a pessoa vai para o centro, diz as últimas palavras e, depois de um
 * silêncio, a carta do papel vira. Até lá, o papel não está em parte nenhuma da cena, nem para o leitor de tela.
 */
export function BanishmentScene({ banishment, onDone }: Readonly<{ banishment: Banishment; onDone: () => void }>) {
  const { player, role, lastWords } = banishment;
  const proceed = useRef<HTMLButtonElement>(null);
  const moments = useMemo<Moment[]>(() => (lastWords ? ['CALLED', 'LAST_WORDS', 'SUSPENSE', 'TRUTH'] : ['CALLED', 'SUSPENSE', 'TRUTH']), [lastWords]);
  const { step, ended, skip } = useSequence(useMemo(() => moments.map((m) => SECONDS[m]), [moments]));
  const moment = moments[step] ?? 'TRUTH';
  const told = moment === 'TRUTH';
  useEffect(() => {
    if (ended) proceed.current?.focus();
  }, [ended]);

  return (
    <Modal open scene label={`O banimento de ${player.name}`} onClose={ended ? onDone : skip}>
      <div className={cx(styles.stage, moment === 'SUSPENSE' && styles.suspense, told && styles.told, told && (role ? TONE[role] : styles.secret), ended && styles.over)}>
        {!ended && (
          <Button variant="quiet" size="sm" className={styles.skip} onClick={skip}>
            Pular
          </Button>
        )}
        <div className={styles.pair} aria-hidden="true">
          <div className={styles.player}>
            <Portrait name={player.name} imageUrl={player.imageUrl} size="xl" hideName eager />
          </div>
          <RoleCard role={told ? role : null} />
        </div>
        <div className={styles.caption}>
          <h2 className={styles.name}>{player.name} foi banido(a)</h2>
          <div className={styles.lines} aria-live="polite">
            {moment === 'LAST_WORDS' && <Words event={{ ...lastWords!, text: LOOK }} />}
            {moment === 'SUSPENSE' && <p className={styles.question}>E então... o que você é?</p>}
            {told && <FormerRole role={role} />}
            {told && !role && <p className={styles.words}>Saiu sem revelar se era Traidor(a) ou Fiel. A verdade só aparece no fim do jogo.</p>}
            {ended && role && lastWords && <Words event={lastWords} />}
          </div>
        </div>
        <div className={styles.proceed}>
          {ended && (
            <Button ref={proceed} size="lg" onClick={onDone}>
              Continuar
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Words({ event }: Readonly<{ event: SimulationEventRecord }>) {
  const { playersById } = useGame();
  return (
    <p className={styles.words}>
      <Line parts={renderEvent(event, playersById).parts} />
    </p>
  );
}

/** A carta do papel, trancada até a hora. Quem leva o segredo sai sem virar a sua. */
function RoleCard({ role }: Readonly<{ role: PlayerRole | null }>) {
  return (
    <div className={cx(styles.card, role && styles.turned)}>
      <div className={styles.sides}>
        <div className={styles.back}>
          <svg viewBox="0 0 60 84">
            <path d="M30 2c17 0 28 12 28 28 0 12-5 17-5 27 0 15-9 25-23 25S7 72 7 57C7 47 2 42 2 30 2 14 13 2 30 2Z" />
            <path className={styles.keyhole} d="M30 22a11 11 0 0 1 5.4 20.6L40 64H20l4.6-21.4A11 11 0 0 1 30 22Z" />
          </svg>
        </div>
        <div className={styles.front}>
          {role === 'TRAITOR' && <DaggerIcon />}
          {role === 'FAITHFUL' && <ShieldIcon />}
        </div>
      </div>
    </div>
  );
}
