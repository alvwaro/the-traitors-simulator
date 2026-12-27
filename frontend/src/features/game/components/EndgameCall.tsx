import { useState } from 'react';
import { useServices } from '../../../app/services';
import { Button } from '../../../components/ui/Button';
import { ConfirmModal } from '../../../components/ui/Modal';
import { GamePhase } from '../../../domain/enums';
import { ENDGAME_MAX_ACTIVE_PLAYERS } from '../../../domain/rules';
import { useAction } from '../../../hooks/useAction';
import { useGame, type GameContextValue } from '../context/GameContext';
import styles from './EndgameCall.module.css';

/** Fases em que a final pode começar (antes da Mesa Final existir). */
export const ENDGAME_PHASES: GamePhase[] = [GamePhase.BREAKFAST, GamePhase.MISSION, GamePhase.ROUND_TABLE, GamePhase.TRAITORS_MEETING];

/**
 * Quando a Mesa Final acontece se a final começar agora (a mesma regra do backend): a mesa redonda de hoje
 * vira a Mesa Final se ainda não aconteceu; senão (ou no 1º dia, que não tem mesa), a noite acontece antes.
 */
export function whenFinalStarts({ state, today }: Pick<GameContextValue, 'state' | 'today'>): string {
  const tableDone = !!today?.roundTables.some((t) => t.kind === 'REGULAR');
  const tableAhead = state.phase === GamePhase.BREAKFAST || state.phase === GamePhase.MISSION || (state.phase === GamePhase.ROUND_TABLE && !tableDone);
  if (state.day === 1 || !tableAhead) return 'A noite ainda acontece; a Mesa Final é no próximo dia.';
  return state.phase === GamePhase.ROUND_TABLE ? 'A mesa redonda de hoje vira a Mesa Final agora.' : 'A mesa redonda de hoje vira a Mesa Final.';
}

/** "Iniciar a final" com a confirmação; ao confirmar, a tela recarrega já na reta final. */
export function StartEndgameButton({ disabled = false }: Readonly<{ disabled?: boolean }>) {
  const game = useGame();
  const { seasonId, refresh } = game;
  const services = useServices();
  const [confirming, setConfirming] = useState(false);
  const start = useAction(() => services.game.startEndgame(seasonId), { success: 'A final começou' });

  return (
    <>
      <Button variant="danger" disabled={disabled} onClick={() => setConfirming(true)}>
        Iniciar a final
      </Button>
      <ConfirmModal
        open={confirming}
        title="Iniciar a final?"
        onClose={() => setConfirming(false)}
        confirmLabel="Iniciar"
        pending={start.pending}
        onConfirm={async () => {
          if (await start.run()) refresh();
          setConfirming(false);
        }}
      >
        <p>{whenFinalStarts(game)}</p>
      </ConfirmModal>
    </>
  );
}

/**
 * Temporada manual com o top 6 (ou menos) no castelo: o convite para iniciar a final aparece à vista,
 * logo abaixo do avançar (fora das informações que se escondem).
 */
export function EndgameCall() {
  const game = useGame();
  const { state } = game;
  const remaining = state.activePlayers.length;
  const open =
    state.season.mode === 'MANUAL' &&
    state.season.status === 'IN_PROGRESS' &&
    remaining >= 2 &&
    remaining <= ENDGAME_MAX_ACTIVE_PLAYERS &&
    !!state.phase &&
    ENDGAME_PHASES.includes(state.phase);
  if (!open) return null;

  return (
    <section className={styles.bar} aria-label="Final">
      <div>
        <p className={styles.title}>Top {remaining}: a final já pode começar</p>
        <p className={styles.text}>{whenFinalStarts(game)}</p>
      </div>
      <StartEndgameButton />
    </section>
  );
}
