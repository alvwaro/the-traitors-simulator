import { useState } from 'react';
import { Portrait } from '../../../../components/player/Portrait';
import { Button } from '../../../../components/ui/Button';
import { chestColor, chestLabel } from '../../../../domain/chests';
import type { PlayerView } from '../../../../domain/models';
import { fireAndForget } from '../../../../lib/async';
import { cx } from '../../../../lib/cx';
import { ChestArt } from '../../chests/ChestArt';
import { useGame } from '../../context/GameContext';
import { useDecision, type OnResult } from '../useDecision';
import styles from '../Player.module.css';

/**
 * Baús do Acaso com você entre os empatados: cada um escolhe o seu, na ordem sorteada. Quem vinha antes
 * já escolheu (o retrato fica no baú); você escolhe um dos livres. A sorte é a mesma em qualquer baú.
 */
export function ChestPickPanel({ me, onResult }: Readonly<{ me: PlayerView; onResult: OnResult }>) {
  const { playersById } = useGame();
  const [chosen, setChosen] = useState<number | null>(null);
  const { send, pending } = useDecision(onResult);
  const pick = me.chestPick;
  if (!pick) return null;
  const owners = new Map(pick.taken.map((t) => [t.chest, playersById.get(t.playerId)]));
  return (
    <section className={cx(styles.panel, styles.tie)}>
      <h3 className={styles.panelTitle}>Baús do Acaso: sua vez</h3>
      <p className={styles.panelHint}>
        O empate persistiu. Um baú para cada empatado: todos guardam um escudo, menos um, que está vazio. Quem abrir o vazio é banido(a) na
        hora. Escolha um dos baús livres.
      </p>
      <ul className={styles.chests}>
        {Array.from({ length: pick.total }, (_, chest) => {
          const owner = owners.get(chest);
          const taken = owners.has(chest);
          const label = chestLabel(chest);
          return (
            <li key={label}>
              <button
                type="button"
                className={cx(styles.chest, chosen === chest && styles.chestChosen)}
                aria-pressed={chosen === chest}
                disabled={taken || pending}
                onClick={() => setChosen(chest)}
              >
                <ChestArt color={chestColor(chest).hex} width={76} label={taken ? `${label}, de ${owner?.name ?? 'outro empatado'}` : `${label}, livre`} />
                <span className={styles.chestName}>{label}</span>
                {taken ? (
                  <span className={styles.chestOwner}>
                    <Portrait name={owner?.name ?? '?'} imageUrl={owner?.imageUrl ?? null} size="xs" hideName />
                    {owner?.name ?? '?'}
                  </span>
                ) : (
                  <span className={styles.chestOwner}>Livre</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className={styles.panelActions}>
        <Button pending={pending} disabled={chosen === null} onClick={fireAndForget(() => send({ chest: chosen }))}>
          {chosen === null ? 'Escolha um baú' : `Ficar com o ${chestLabel(chosen).toLowerCase()}`}
        </Button>
      </div>
    </section>
  );
}

/**
 * O Poder do Perdão nas suas mãos (você guardou mais ouro nos espantalhos): o mais votado ainda não revelou o
 * papel. Perdoado(a), ninguém sai esta noite e o papel dele(a) continua em segredo. O poder só vale nesta mesa.
 */
export function PardonPanel({ me, onResult }: Readonly<{ me: PlayerView; onResult: OnResult }>) {
  const { playersById } = useGame();
  const [choice, setChoice] = useState<boolean | null>(null);
  const { send, pending } = useDecision(onResult);
  const target = me.pardon ? playersById.get(me.pardon.targetId) : undefined;
  if (!me.pardon) return null;
  const name = target?.name ?? 'o(a) mais votado(a)';
  return (
    <section className={cx(styles.panel, styles.seer)}>
      <h3 className={styles.panelTitle}>O Poder do Perdão</h3>
      <div className={styles.pardonTarget}>
        <Portrait name={name} imageUrl={target?.imageUrl ?? null} size="sm" hideName />
        <p className={styles.panelHint}>
          <strong>{name}</strong> foi o(a) mais votado(a). Você guardou mais ouro no campo dos espantalhos e pode perdoar: ninguém sai esta noite e o
          papel de {name} segue em segredo. O poder só vale nesta mesa.
        </p>
      </div>
      <div className={styles.choice}>
        <button type="button" aria-pressed={choice === true} className={cx(styles.choiceButton, choice === true && styles.choiceEnd)} onClick={() => setChoice(true)}>
          Perdoar {name}
        </button>
        <button type="button" aria-pressed={choice === false} className={cx(styles.choiceButton, choice === false && styles.choiceBanish)} onClick={() => setChoice(false)}>
          Deixar o banimento seguir
        </button>
      </div>
      <div className={styles.panelActions}>
        <Button pending={pending} disabled={choice === null} onClick={fireAndForget(() => send({ pardon: choice }))}>
          Decidir
        </Button>
      </div>
    </section>
  );
}
