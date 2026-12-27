import { useMemo, useState, type ReactNode } from 'react';
import { PortraitGrid } from '../../../../components/player/PortraitGrid';
import type { Player, RoundTableRecord } from '../../../../domain/models';
import { persistentTie, tally } from '../../../../domain/votes';
import { cx } from '../../../../lib/cx';
import type { VoteDraft } from '../../../../services/api/PhaseService';
import type { Elimination } from '../../components/EliminationReveal';
import { VoteBoard } from './VoteBoard';
import styles from './Shared.module.css';

/** Como sai o banido de um empate que persistiu: escolhido à mão ou pelos Baús do Acaso. */
export type Tiebreak = 'CHOOSE' | 'CHESTS';

/**
 * Votos de uma mesa e quem será banido: sem escolha manual, o mais votado (sem empate) é sugerido.
 * `seatedIds`: quem está à mesa (para saber se o empate persistiu ou se ainda cabe a revotação).
 * `revealByDefault`: se o banido revela o papel, até alguém mudar (na final, segue a rodada anterior).
 * Quem usa publica os votos para a arte (useShareVotes) quando eles valem.
 */
export function useBallot(seatedIds: readonly string[], revealByDefault = true) {
  const [votes, setVotes] = useState<VoteDraft[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [tiebreak, setTiebreak] = useState<Tiebreak>('CHOOSE');
  const [revealRole, setRevealRole] = useState(revealByDefault);
  const leaders = useMemo(() => tally(votes).leaders, [votes]);
  const tied = persistentTie(votes, seatedIds);
  const banishedId = chosen ?? (leaders.length === 1 ? leaders[0] : null);
  return {
    votes,
    setVotes,
    leaders,
    banishedId,
    /** Empate que persistiu (na revotação, ou com todos empatados): os empatados. */
    tied,
    tiebreak,
    setTiebreak,
    /** Os Baús do Acaso vão decidir: o botão de banir dá lugar aos baús. */
    byChests: tiebreak === 'CHESTS' && tied.length > 0,
    /** O banido conta à mesa se era Traidor(a) ou Fiel (padrão) ou sai levando o segredo. */
    revealRole,
    setRevealRole,
    /** Clicar em quem já está escolhido desfaz a escolha. */
    toggle: (id: string) => setChosen(id === banishedId ? null : id),
    reset: () => {
      setVotes([]);
      setChosen(null);
      setTiebreak('CHOOSE');
      setRevealRole(revealByDefault);
    },
  };
}

export type Ballot = ReturnType<typeof useBallot>;

interface BanishmentPickerProps {
  players: Player[];
  ballot: Ballot;
  /** "Mais votado(a)" sob os líderes. */
  markLeaders?: boolean;
  /** Os Baús do Acaso para os empatados (aparecem como opção quando o empate persiste). */
  chests?: (tied: Player[]) => ReactNode;
}

/**
 * Quadro de votos e a escolha do banido. Empate que persistiu: escolher o banido à mão
 * ou deixar os Baús do Acaso decidirem. Por último, se o banido revela o papel ao sair.
 */
export function BanishmentPicker({ players, ballot, markLeaders = false, chests }: Readonly<BanishmentPickerProps>) {
  const tied = players.filter((p) => ballot.tied.includes(p.id));
  const offerChests = !!chests && tied.length > 0;
  return (
    <>
      <VoteBoard players={players} value={ballot.votes} onChange={ballot.setVotes} />
      {offerChests && (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Desempate</h3>
          <div className={cx(styles.toggle, styles.wideToggle)} role="group" aria-label="Como desempatar">
            <button type="button" aria-pressed={!ballot.byChests} onClick={() => ballot.setTiebreak('CHOOSE')}>
              Escolher o banido
            </button>
            <button type="button" aria-pressed={ballot.byChests} onClick={() => ballot.setTiebreak('CHESTS')}>
              Baús do Acaso
            </button>
          </div>
        </div>
      )}
      <RevealChoice ballot={ballot} />
      {chests && offerChests && ballot.byChests ? (
        chests(tied)
      ) : (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Banido(a)</h3>
          <PortraitGrid
            items={players}
            size="sm"
            selectedIds={ballot.banishedId ? [ballot.banishedId] : []}
            onToggle={ballot.toggle}
            caption={markLeaders ? (p) => (ballot.leaders.includes(p.id) ? 'Mais votado(a)' : null) : undefined}
          />
        </div>
      )}
    </>
  );
}

/** Revelar ou não, à mesa, se quem sai era Traidor(a) ou Fiel (como na reta final do programa). */
function RevealChoice({ ballot }: Readonly<{ ballot: Ballot }>) {
  return (
    <div className={styles.section}>
      <h3 className={styles.sectionTitle}>Ao sair</h3>
      <div className={cx(styles.toggle, styles.wideToggle)} role="group" aria-label="Revelar o papel de quem sai">
        <button type="button" aria-pressed={ballot.revealRole} onClick={() => ballot.setRevealRole(true)}>
          Revelar o papel
        </button>
        <button type="button" aria-pressed={!ballot.revealRole} onClick={() => ballot.setRevealRole(false)}>
          Não revelar
        </button>
      </div>
      {!ballot.revealRole && <p className={styles.hint}>A mesa não fica sabendo se era Traidor(a) ou Fiel. O papel aparece no fim do jogo.</p>}
    </div>
  );
}

/** A revelação de quem a mesa baniu: o papel que a API revelou (ou o que a tela já sabia) ou, sem revelação, o segredo. */
export function banishmentOf(player: Player, record: RoundTableRecord): Elimination {
  return { player, kind: 'BANISHED', role: record.revealedRole ?? player.role, roleHidden: record.revealedRole === null };
}
