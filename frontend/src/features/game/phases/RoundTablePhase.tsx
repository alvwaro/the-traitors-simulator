import { useState } from 'react';
import { useServices } from '../../../app/services';
import { Portrait } from '../../../components/player/Portrait';
import { Button } from '../../../components/ui/Button';
import { emptyChestOwner } from '../../../domain/chests';
import type { Player, RoundTableRecord } from '../../../domain/models';
import { tally } from '../../../domain/votes';
import { useAction } from '../../../hooks/useAction';
import type { RoundTableInput } from '../../../services/api/PhaseService';
import { ChestsOfChance } from '../chests/ChestsOfChance';
import { OpenedChests } from '../chests/OpenedChests';
import { EliminationReveal, type Elimination } from '../components/EliminationReveal';
import { useGame } from '../context/GameContext';
import { useShareVotes } from '../story/StoryContext';
import { BanishmentPicker, banishmentOf, useBallot } from './shared/Banishment';
import styles from './shared/Shared.module.css';
import { BanishedRole } from '../components/BanishedRole';
import { fireAndForget } from '../../../lib/async';

/** Banimento registrado; `byChests`: os Baús do Acaso decidiram (a revelação espera os baús abrirem). */
export type OnBanished = (elimination: Elimination, byChests: boolean) => void;

export function RoundTablePhase() {
  const { today } = useGame();
  const [revealed, setRevealed] = useState<Elimination | null>(null);
  // Baús do Acaso: primeiro os baús abrem na tela, depois vem a revelação do banido.
  const [afterChests, setAfterChests] = useState<Elimination | null>(null);
  const existing = today?.roundTables.find((t) => t.kind === 'REGULAR');

  function chestsOpened() {
    setRevealed(afterChests);
    setAfterChests(null);
  }

  return (
    <>
      {existing ? (
        <RoundTableResult record={existing} opening={!!afterChests} onOpened={chestsOpened} />
      ) : (
        <RoundTableForm onBanished={(e, byChests) => (byChests ? setAfterChests(e) : setRevealed(e))} />
      )}
      <EliminationReveal elimination={revealed} onClose={() => setRevealed(null)} />
    </>
  );
}

interface RoundTableResultProps {
  record: RoundTableRecord;
  /** Os baús acabaram de ser abertos: o resultado aparece depois da abertura. */
  opening?: boolean;
  onOpened?: () => void;
}

export function RoundTableResult({ record, opening = false, onOpened }: Readonly<RoundTableResultProps>) {
  const { playersById } = useGame();
  const banished = record.banishedPlayerId ? playersById.get(record.banishedPlayerId) : undefined;
  const pardoned = record.pardonedPlayerId ? playersById.get(record.pardonedPlayerId) : undefined;
  const result = tally(record.votes);
  const chests = record.chests ?? [];
  if (pardoned) return <PardonResult pardoned={pardoned} counts={result.counts} chests={chests.length > 0} />;
  if (!banished) return null;

  return (
    <div className={styles.formStack}>
      {!opening && (
        <div className={styles.result}>
          <Portrait name={banished.name} imageUrl={banished.imageUrl} status="BANISHED" size="lg" hideName />
          <div className={styles.resultText}>
            <p className={styles.resultTitle}>{banished.name} foi banido(a)</p>
            <p>
              <BanishedRole player={banished} traitorClass={styles.traitorText} faithfulClass={styles.faithfulText} />
            </p>
            {result.counts.length > 0 && (
              <p className={styles.resultMeta}>{result.counts.map(([id, n]) => `${playersById.get(id)?.name ?? '?'} ${n}`).join(' · ')}</p>
            )}
            {chests.length > 0 && <p className={styles.resultMeta}>O empate persistiu e o baú vazio decidiu.</p>}
          </div>
        </div>
      )}
      {chests.length > 0 && <OpenedChests chests={chests} opening={opening} onOpened={onOpened} />}
    </div>
  );
}

/** Poder do Perdão: o mais votado foi perdoado; ninguém saiu e o papel dele(a) segue em segredo. */
function PardonResult({ pardoned, counts, chests }: Readonly<{ pardoned: Player; counts: [string, number][]; chests: boolean }>) {
  const { playersById } = useGame();
  return (
    <div className={styles.result}>
      <Portrait name={pardoned.name} imageUrl={pardoned.imageUrl} size="lg" hideName />
      <div className={styles.resultText}>
        <p className={styles.resultTitle}>{pardoned.name} foi perdoado(a)</p>
        <p>O Poder do Perdão cancelou o banimento: ninguém saiu desta mesa, e o papel de {pardoned.name} segue em segredo.</p>
        {counts.length > 0 && <p className={styles.resultMeta}>{counts.map(([id, n]) => `${playersById.get(id)?.name ?? '?'} ${n}`).join(' · ')}</p>}
        {chests && <p className={styles.resultMeta}>O empate persistiu e o baú vazio apontou {pardoned.name}, que acabou perdoado(a).</p>}
      </div>
    </div>
  );
}

function RoundTableForm({ onBanished }: Readonly<{ onBanished: OnBanished }>) {
  const { state, seasonId, refresh } = useGame();
  const { phases } = useServices();
  const players = state.activePlayers;
  const ballot = useBallot(players.map((p) => p.id));
  useShareVotes(ballot.votes);
  const banished = players.find((p) => p.id === ballot.banishedId);

  const save = useAction((input: RoundTableInput) => phases.roundTable(seasonId, input));

  async function register(input: RoundTableInput, byChests: boolean): Promise<boolean> {
    const target = players.find((p) => p.id === input.banishedPlayerId);
    const record = await save.run(input);
    if (!record || !target) return false;
    onBanished(banishmentOf(target, record), byChests);
    refresh();
    return true;
  }

  return (
    <div className={styles.formStack}>
      <BanishmentPicker
        players={players}
        ballot={ballot}
        markLeaders
        chests={(tied) => (
          <ChestsOfChance
            key={tied.map((p) => p.id).join('|')}
            tied={tied}
            pending={save.pending}
            onOpen={(chests) => register({ banishedPlayerId: emptyChestOwner(chests) ?? '', votes: ballot.votes, chests, revealRole: ballot.revealRole }, true)}
          />
        )}
      />

      {!ballot.byChests && (
        <div className={styles.submitRow}>
          <Button
            pending={save.pending}
            disabled={!banished}
            onClick={fireAndForget(async () => {
              if (banished) await register({ banishedPlayerId: banished.id, votes: ballot.votes, revealRole: ballot.revealRole }, false);
            })}
          >
            {banished ? `Banir ${banished.name}` : 'Escolha quem será banido(a)'}
          </Button>
        </div>
      )}
    </div>
  );
}
