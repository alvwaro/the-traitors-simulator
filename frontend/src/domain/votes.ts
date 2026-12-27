import { revoteVoters, tiedIn, type VoteLike } from '@traitors/shared';
import { gameRng } from '../lib/random';

// A apuração é a mesma do backend: o banido precisa estar entre os mais votados da última rodada.
// Na revotação de um empate só os empatados recebem votos e eles não votam; se o empate persistir,
// os Baús do Acaso podem decidir.
export { lastRound, persistentTie, revoteVoters, tally, tiedIn, type Tally, type VoteLike } from '@traitors/shared';

/**
 * Tira das revotações os votos que deixaram de valer depois de uma mudança nas rodadas anteriores:
 * revotação sem empate antes dela some inteira; voto de empatado ou em quem não empatou sai.
 */
export function keepRevoteRule<V extends VoteLike>(votes: readonly V[]): V[] {
  const kept = votes.filter((v) => v.round === 1);
  const revotes = [...new Set(votes.map((v) => v.round))].filter((r) => r > 1).sort((a, b) => a - b);
  for (const round of revotes) {
    const tied = tiedIn(kept, round - 1);
    if (!tied.length) break;
    kept.push(...votes.filter((v) => v.round === round && !tied.includes(v.voterId) && tied.includes(v.targetId)));
  }
  return kept;
}

/**
 * Sorteia um voto para cada votante. Numa revotação (round > 1) só os empatados
 * da rodada anterior podem receber votos e eles não votam, como no programa.
 */
export function drawVotes(
  voterIds: readonly string[],
  votes: readonly VoteLike[],
  round: number,
  random: () => number = gameRng,
): VoteLike[] {
  const tied = round > 1 ? tiedIn(votes, round - 1) : [];
  const voters = tied.length ? revoteVoters(voterIds, tied) : voterIds;
  const candidates = tied.length ? tied : voterIds;
  return voters.flatMap((voterId) => {
    const options = candidates.filter((id) => id !== voterId);
    if (!options.length) return [];
    return [{ voterId, targetId: options[Math.floor(random() * options.length)], round }];
  });
}
