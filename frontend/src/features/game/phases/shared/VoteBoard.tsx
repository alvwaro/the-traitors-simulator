import { useState } from 'react';
import { Portrait } from '../../../../components/player/Portrait';
import { Button } from '../../../../components/ui/Button';
import { Select } from '../../../../components/ui/Form';
import type { Player } from '../../../../domain/models';
import { drawVotes, keepRevoteRule, revoteVoters, tally, tiedIn } from '../../../../domain/votes';
import { cx } from '../../../../lib/cx';
import type { VoteDraft } from '../../../../services/api/PhaseService';
import styles from './VoteBoard.module.css';

interface VoteBoardProps {
  players: Player[];
  value: VoteDraft[];
  onChange: (votes: VoteDraft[]) => void;
}

/** "Ana", "Ana e Bia", "Ana, Bia e Caio". */
function names(list: readonly Player[]): string {
  const all = list.map((p) => p.name);
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} e ${all.at(-1)}` : all.join('');
}

/**
 * Quadro de votação: cada jogador escolhe em quem vota.
 * Em caso de empate, cada empatado faz um último apelo e dá para abrir uma revotação (rodada 2, 3...):
 * só os empatados recebem votos, e eles não votam.
 */
export function VoteBoard({ players, value, onChange }: Readonly<VoteBoardProps>) {
  const rounds = Math.max(1, ...value.map((v) => v.round));
  const [round, setRound] = useState(rounds);
  const byId = new Map(players.map((p) => [p.id, p]));
  const ids = players.map((p) => p.id);

  // Numa revotação, os empatados da rodada anterior só recebem votos.
  const tiedBefore = round > 1 ? tiedIn(value, round - 1) : [];
  const voters = tiedBefore.length ? players.filter((p) => !tiedBefore.includes(p.id)) : players;
  const targetsOf = (voter: Player) => (tiedBefore.length ? players.filter((p) => tiedBefore.includes(p.id)) : players.filter((p) => p.id !== voter.id));

  const voteOf = (voterId: string) => value.find((v) => v.voterId === voterId && v.round === round)?.targetId ?? '';

  /** Mudou uma rodada: revotações seguintes que perderam o empate (ou o sentido) são ajustadas. */
  const change = (votes: VoteDraft[]) => onChange(keepRevoteRule(votes));

  function setVote(voterId: string, targetId: string) {
    const rest = value.filter((v) => !(v.voterId === voterId && v.round === round));
    change(targetId ? [...rest, { voterId, targetId, round }] : rest);
  }

  function drawRound() {
    const others = value.filter((v) => v.round !== round);
    change([...others, ...drawVotes(ids, value, round)]);
  }

  function addRound() {
    setRound(rounds + 1);
    // Sem votos a nova rodada não existe; o primeiro voto a cria.
  }

  function removeRound(r: number) {
    change(value.filter((v) => v.round !== r).map((v) => (v.round > r ? { ...v, round: v.round - 1 } : v)));
    setRound(Math.max(1, r - 1));
  }

  const result = tally(value, round);
  const totalRounds = Math.max(rounds, round);
  // Revotação só depois de um empate, e só se sobrar alguém para votar (quem empatou não vota).
  const tiedLast = tiedIn(value, totalRounds);
  const canRevote = tiedLast.length > 1 && revoteVoters(ids, tiedLast).length > 0;
  const tiedHere = result.leaders.length > 1 ? players.filter((p) => result.leaders.includes(p.id)) : [];

  return (
    <div className={styles.board}>
      <div className={styles.rounds} role="tablist">
        {Array.from({ length: totalRounds }, (_, i) => i + 1).map((r) => (
          <button key={r} type="button" role="tab" aria-selected={r === round} className={styles.roundTab} onClick={() => setRound(r)}>
            {r === 1 ? 'Votação' : `Revotação ${r - 1}`}
          </button>
        ))}
        <Button variant="ghost" size="sm" className={styles.drawButton} onClick={drawRound}>
          Sortear votos
        </Button>
        <Button variant="quiet" size="sm" onClick={addRound} disabled={!canRevote || round !== totalRounds}>
          Abrir revotação
        </Button>
        {round > 1 && (
          <Button variant="quiet" size="sm" onClick={() => removeRound(round)}>
            Descartar rodada
          </Button>
        )}
      </div>

      {tiedBefore.length > 0 && (
        <p className={styles.revoteNote}>
          Revotação: só {names(players.filter((p) => tiedBefore.includes(p.id)))} podem receber votos, e quem empatou não vota.
        </p>
      )}

      <div className={styles.grid}>
        <ul className={styles.ballots}>
          {voters.map((voter) => (
            <li key={voter.id} className={styles.ballot}>
              <Portrait name={voter.name} imageUrl={voter.imageUrl} size="xs" hideName />
              <div className={styles.ballotBody}>
                <span className={styles.voter}>{voter.name}</span>
                <Select value={voteOf(voter.id)} onChange={(e) => setVote(voter.id, e.target.value)} aria-label={`Voto de ${voter.name}`}>
                <option value="">Sem voto</option>
                {targetsOf(voter).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                </Select>
              </div>
            </li>
          ))}
        </ul>

        <div className={styles.tally}>
          <h4 className={styles.tallyTitle}>Apuração</h4>
          {result.counts.length === 0 ? (
            <p className={styles.empty}>Votos opcionais.</p>
          ) : (
            <ol className={styles.bars}>
              {result.counts.map(([id, count]) => (
                <li key={id} className={cx(styles.barRow, result.leaders.includes(id) && styles.leader)}>
                  <span className={styles.barName}>{byId.get(id)?.name ?? '?'}</span>
                  <span className={styles.bar} style={{ width: `${(count / result.counts[0][1]) * 100}%` }} />
                  <span className={styles.barCount}>{count}</span>
                </li>
              ))}
            </ol>
          )}
          {tiedHere.length > 0 && <TieNote tied={tiedHere} latest={round === totalRounds} revote={round > 1} canRevote={canRevote} />}
        </div>
      </div>
    </div>
  );
}

/**
 * O que fazer com o empate: na votação, o último apelo e a revotação; depois dela
 * (ou com todos empatados), o empate persistiu e os Baús do Acaso podem decidir.
 */
function TieNote({ tied, latest, revote, canRevote }: Readonly<{ tied: Player[]; latest: boolean; revote: boolean; canRevote: boolean }>) {
  if (!latest) return <p className={styles.tie}>Empate.</p>;
  if (!revote && canRevote) {
    return (
      <p className={styles.tie}>
        Empate entre {names(tied)}. Cada um faz um último apelo; depois, abra a revotação.
      </p>
    );
  }
  return (
    <p className={styles.tie}>
      {revote ? `O empate persistiu entre ${names(tied)}.` : 'Todos à mesa empataram: não sobra ninguém para votar de novo.'} Os Baús do Acaso podem decidir.
    </p>
  );
}
