import { Portrait } from '../../../components/player/Portrait';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import type { PlayerRole, PlayerStatus } from '../../../domain/enums';
import type { GameState, Player } from '../../../domain/models';
import styles from './EliminationReveal.module.css';

/** O banimento tem a própria cena (ver scenes/BanishmentScene). */
export type EliminationKind = Extract<PlayerStatus, 'MURDERED' | 'WITHDRAWN'>;

export interface Elimination {
  player: Player;
  kind: EliminationKind;
  role: PlayerRole;
}

const HEADLINE: Record<EliminationKind, (name: string) => string> = {
  MURDERED: (name) => `${name} foi assassinado(a)`,
  WITHDRAWN: (name) => `${name} deixou o castelo`,
};

const FORMER_ROLE: Record<PlayerRole, { text: string; tone: string }> = {
  TRAITOR: { text: 'Era um(a) Traidor(a)', tone: styles.traitor },
  FAITHFUL: { text: 'Era um(a) Fiel', tone: styles.faithful },
};

/** O anúncio do papel de quem saiu, na cor dele (null: saiu sem revelar). */
export function FormerRole({ role }: Readonly<{ role: PlayerRole | null }>) {
  const { text, tone } = role ? FORMER_ROLE[role] : { text: 'Papel em segredo', tone: styles.secret };
  return <p className={`${styles.role} ${tone}`}>{text}</p>;
}

/** Quem acabou de sair do jogo sem ser pela mesa. */
export function newElimination(before: GameState, after: GameState): Elimination | null {
  const known = new Set(before.eliminatedPlayers.map((p) => p.id));
  const out = after.eliminatedPlayers.findLast((p) => !known.has(p.id));
  return out?.status === 'MURDERED' || out?.status === 'WITHDRAWN' ? { player: out, kind: out.status, role: out.role } : null;
}

/** A saída de um jogador fora da mesa: assassinato ou desistência. */
export function EliminationReveal({ elimination, onClose }: Readonly<{ elimination: Elimination | null; onClose: () => void }>) {
  return (
    <Modal
      open={!!elimination}
      dramatic
      onClose={onClose}
      footer={
        <Button variant="ghost" onClick={onClose}>
          Continuar
        </Button>
      }
    >
      {elimination && (
        <div className={styles.reveal}>
          <Portrait name={elimination.player.name} imageUrl={elimination.player.imageUrl} status={elimination.kind} size="xl" hideName />
          <p className={styles.headline}>{HEADLINE[elimination.kind](elimination.player.name)}</p>
          <FormerRole role={elimination.role} />
        </div>
      )}
    </Modal>
  );
}
