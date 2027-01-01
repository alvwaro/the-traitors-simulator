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
import { useGame } from '../context/GameContext';
import { useShareVotes } from '../story/StoryContext';
import { BanishmentPicker, useBallot } from './shared/Banishment';
import styles from './shared/Shared.module.css';
import { TableCeremony, type Ceremony } from './shared/TableCeremony';
import { BanishedRole } from '../components/BanishedRole';
import { fireAndForget } from '../../../lib/async';

export function RoundTablePhase() {
  const { today } = useGame();
  // A mesa que acabou de ser registrada: o resultado espera os votos e a saída serem contados.
  const [ceremony, setCeremony] = useState<Ceremony | null>(null);
  const existing = today?.roundTables.find((t) => t.kind === 'REGULAR');
  if (ceremony) return <TableCeremony {...ceremony} onDone={() => setCeremony(null)} />;
  return existing ? <RoundTableResult record={existing} /> : <RoundTableForm onRegistered={setCeremony} />;
}

export function RoundTableResult({ record }: Readonly<{ record: RoundTableRecord }>) {
  const { playersById } = useGame();
  const banished = record.banishedPlayerId ? playersById.get(record.banishedPlayerId) : undefined;
  const pardoned = record.pardonedPlayerId ? playersById.get(record.pardonedPlayerId) : undefined;
  const result = tally(record.votes);
  const chests = record.chests ?? [];
  if (pardoned) return <PardonResult pardoned={pardoned} counts={result.counts} chests={chests.length > 0} />;
  if (!banished) return null;

  return (
    <div className={styles.formStack}>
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
      {chests.length > 0 && <OpenedChests chests={chests} />}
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

function RoundTableForm({ onRegistered }: Readonly<{ onRegistered: (ceremony: Ceremony) => void }>) {
  const { state, seasonId, refresh } = useGame();
  const { phases } = useServices();
  const players = state.activePlayers;
  const ballot = useBallot(players.map((p) => p.id));
  useShareVotes(ballot.votes);
  const banished = players.find((p) => p.id === ballot.banishedId);

  const save = useAction((input: RoundTableInput) => phases.roundTable(seasonId, input));

  async function register(input: RoundTableInput): Promise<boolean> {
    const record = await save.run(input);
    if (!record) return false;
    onRegistered({ record, seatedIds: players.map((p) => p.id), banished: players.find((p) => p.id === input.banishedPlayerId) });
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
            onOpen={(chests) => register({ banishedPlayerId: emptyChestOwner(chests) ?? '', votes: ballot.votes, chests, revealRole: ballot.revealRole })}
          />
        )}
      />

      {!ballot.byChests && (
        <div className={styles.submitRow}>
          <Button
            pending={save.pending}
            disabled={!banished}
            onClick={fireAndForget(async () => {
              if (banished) await register({ banishedPlayerId: banished.id, votes: ballot.votes, revealRole: ballot.revealRole });
            })}
          >
            {banished ? `Banir ${banished.name}` : 'Escolha quem será banido(a)'}
          </Button>
        </div>
      )}
    </div>
  );
}
