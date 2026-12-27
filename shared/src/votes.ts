/** O mínimo de um voto da mesa redonda para apurar (rodada 1 = votação; 2+ = revotação dos empatados). */
export interface VoteLike {
  voterId: string;
  targetId: string;
  round: number;
}

export interface Tally {
  round: number;
  /** [alvo, votos], do mais votado para o menos votado. */
  counts: [string, number][];
  /** Os mais votados (mais de um = empate). */
  leaders: string[];
}

/** Os mais votados: quem tem a maior contagem positiva (vazio quando ninguém recebeu voto). */
export function leadersOf(counts: ReadonlyMap<string, number>): string[] {
  const max = Math.max(0, ...counts.values());
  return max > 0 ? [...counts].filter(([, count]) => count === max).map(([id]) => id) : [];
}

/** Soma os votos de cada alvo. */
export function countVotes(targetIds: Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of targetIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

/** A última rodada registrada (revotação, se houve empate). */
export function lastRound(votes: readonly VoteLike[]): number {
  return Math.max(1, ...votes.map((v) => v.round));
}

/** Apura uma rodada (por padrão, a última): o banido precisa estar entre os mais votados. */
export function tally(votes: readonly VoteLike[], round = lastRound(votes)): Tally {
  const counts = countVotes(votes.filter((v) => v.round === round).map((v) => v.targetId));
  return { round, counts: [...counts].sort((a, b) => b[1] - a[1]), leaders: leadersOf(counts) };
}

/** Quem empatou na rodada (vazio quando ela tem um mais votado ou não tem votos). */
export function tiedIn(votes: readonly VoteLike[], round: number): string[] {
  const { leaders } = tally(votes, round);
  return leaders.length > 1 ? leaders : [];
}

/**
 * Quem vota na revotação de um empate: todos à mesa, menos os empatados
 * (eles fazem o último apelo e só eles podem receber votos).
 */
export function revoteVoters(seatedIds: readonly string[], tiedIds: readonly string[]): string[] {
  return seatedIds.filter((id) => !tiedIds.includes(id));
}

/** Um voto da revotação fora da regra: sem empate na rodada anterior, voto de empatado ou em quem não empatou. */
export type RevoteProblem =
  | { kind: 'NO_TIE'; round: number }
  | { kind: 'TIED_VOTER'; round: number; voterId: string }
  | { kind: 'UNTIED_TARGET'; round: number; targetId: string; tiedIds: string[] };

/**
 * Confere as revotações (rodadas 2+): cada uma só existe depois de um empate na rodada anterior,
 * só os empatados recebem votos e eles não votam. Devolve o primeiro problema (null = tudo certo).
 */
export function revoteProblem(votes: readonly VoteLike[]): RevoteProblem | null {
  const revotes = [...new Set(votes.map((v) => v.round))].filter((r) => r > 1).sort((a, b) => a - b);
  for (const round of revotes) {
    const tied = tiedIn(votes, round - 1);
    if (tied.length === 0) return { kind: 'NO_TIE', round };
    for (const v of votes.filter((x) => x.round === round)) {
      if (tied.includes(v.voterId)) return { kind: 'TIED_VOTER', round, voterId: v.voterId };
      if (!tied.includes(v.targetId)) return { kind: 'UNTIED_TARGET', round, targetId: v.targetId, tiedIds: tied };
    }
  }
  return null;
}

/**
 * Empate que persistiu: a última rodada terminou empatada depois de uma revotação, ou empatou com
 * todos à mesa (aí ninguém sobra para votar na revotação). É quando a decisão vai para os Baús do Acaso.
 * Devolve os empatados (vazio se a mesa tem um mais votado ou se ainda cabe a revotação).
 */
export function persistentTie(votes: readonly VoteLike[], seatedIds: readonly string[]): string[] {
  const round = lastRound(votes);
  const tied = tiedIn(votes, round);
  if (tied.length === 0) return [];
  if (round > 1 || revoteVoters(seatedIds, tied).length === 0) return tied;
  return [];
}
