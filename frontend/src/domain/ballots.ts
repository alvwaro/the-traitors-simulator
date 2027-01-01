import { countVotes, leadersOf, tiedIn } from '@traitors/shared';
import { joinNames } from '../lib/text';
import type { EndgameChoice } from './enums';
import type { RoundTableRecord, SimulationEventRecord } from './models';

/** Um voto da mesa, narrado pela simulação ou registrado à mão. */
export interface CastVote {
  id: string;
  voterId: string;
  /** Em quem votou (no Fogo da Verdade, ninguém). */
  targetId?: string;
  /** O que jogou no Fogo da Verdade. */
  choice?: EndgameChoice;
}

/** Uma rodada de votos inteira, na ordem em que a mesa ouviu. */
export interface Ballot {
  votes: CastVote[];
  /** Quem está à mesa (numa revotação, também os empatados, que não votam). */
  seatedIds: string[];
  /** Revotação: os empatados da rodada anterior, os únicos que recebem votos. */
  tiedIds: string[];
  /** Deu empate, e a mesa votou de novo. */
  revoted: boolean;
}

/** Uma rodada na narrativa: da linha `from` até antes da `to`, com o que a mesa comentou entre um voto e outro. */
export interface NarratedBallot extends Ballot {
  from: number;
  to: number;
  notes: SimulationEventRecord[];
}

export interface Score {
  playerId: string;
  votes: number;
}

/** Um pedaço da história: uma rodada de votos ou um acontecimento qualquer. */
export type StoryPiece = { ballot: NarratedBallot; event?: undefined } | { ballot?: undefined; event: SimulationEventRecord };

const countsOf = (votes: readonly CastVote[]) => countVotes(votes.flatMap((v) => v.targetId ?? []));

/** Quantos votos cada um recebeu, na ordem em que os nomes foram aparecendo. */
export const scoresOf = (votes: readonly CastVote[]): Score[] => [...countsOf(votes)].map(([playerId, count]) => ({ playerId, votes: count }));

/** Os mais votados (mais de um: empate). */
export const leadersIn = (votes: readonly CastVote[]): string[] => leadersOf(countsOf(votes));

/** As escolhas do Fogo da Verdade: ninguém recebe voto. */
export const isFire = ({ votes }: { votes: readonly CastVote[] }): boolean => votes.every((v) => !v.targetId);

/** O que cada um joga no Fogo da Verdade. */
export const fireChoiceLabel: Record<EndgameChoice, string> = { END_GAME: 'encerrar o jogo', BANISH_AGAIN: 'banir mais alguém' };

/** O nome da rodada: com empate há mais de uma, e cada uma diz qual é. */
export function ballotTitle(ballot: Ballot, nameOf: (playerId: string) => string): string {
  if (isFire(ballot)) return 'Escolhas no fogo';
  if (ballot.tiedIds.length) return `Revotação entre ${joinNames(ballot.tiedIds.map(nameOf))}`;
  return ballot.revoted ? 'Primeira votação' : 'Votos';
}

/** O voto narrado: quem votou e em quem. No Fogo da Verdade não há alvo, e a escolha está na frase. */
function voteIn({ id, text, playerIds: [voterId, targetId] }: SimulationEventRecord): CastVote {
  if (targetId) return { id, voterId, targetId };
  return { id, voterId, choice: text.includes(fireChoiceLabel.END_GAME) ? 'END_GAME' : 'BANISH_AGAIN' };
}

/** O voto é da mesma rodada? Quem vota de novo já está em outra, e as escolhas no fogo são outra conta. */
const belongsTo = (ballot: Ballot, vote: CastVote): boolean => isFire(ballot) === !vote.targetId && !ballot.votes.some((v) => v.voterId === vote.voterId);

const everyoneIn = (votes: readonly CastVote[]): string[] => [...new Set([...votes.map((v) => v.voterId), ...votes.flatMap((v) => v.targetId ?? [])])];

/** Uma rodada que começa: depois de um empate, é a revotação dos empatados. */
function nextBallot(previous: NarratedBallot | undefined, vote: CastVote, from: number): NarratedBallot {
  const leaders = previous && vote.targetId ? leadersIn(previous.votes) : [];
  const revote = previous && leaders.length > 1;
  if (revote) previous.revoted = true;
  return { votes: [], seatedIds: revote ? previous.seatedIds : [], tiedIds: revote ? leaders : [], revoted: false, from, to: from, notes: [] };
}

/**
 * A história com cada rodada de votos num pedaço só. O que se comenta entre um voto e outro (uma aliança rompida, uma
 * acusação que não virou voto) fica junto dela: partida, a rodada mostraria um placar incompleto.
 */
export function gatherBallots(story: readonly SimulationEventRecord[]): StoryPiece[] {
  const pieces: StoryPiece[] = [];
  let ballot: NarratedBallot | undefined;
  let sinceVote: SimulationEventRecord[] = [];
  for (const [i, event] of story.entries()) {
    if (event.kind !== 'VOTE') {
      pieces.push({ event });
      sinceVote.push(event);
      continue;
    }
    const vote = voteIn(event);
    if (ballot && belongsTo(ballot, vote)) {
      pieces.length -= sinceVote.length;
      ballot.notes.push(...sinceVote);
    } else {
      ballot = nextBallot(ballot, vote, i);
      pieces.push({ ballot });
    }
    ballot.votes.push(vote);
    ballot.to = i + 1;
    if (!ballot.tiedIds.length) ballot.seatedIds = everyoneIn(ballot.votes);
    sinceVote = [];
  }
  return pieces;
}

/** As rodadas de uma mesa registrada à mão: as escolhas no fogo (na final), os votos e as revotações. */
export function ballotsOf({ votes, endgameVotes }: Pick<RoundTableRecord, 'votes' | 'endgameVotes'>, seatedIds: string[]): Ballot[] {
  const rounds = [...new Set(votes.map((v) => v.round))].sort((a, b) => a - b);
  const fire = endgameVotes.map(({ id, voterId, choice }): CastVote => ({ id, voterId, choice }));
  const tables = rounds.map((round) => ({
    votes: votes.filter((v) => v.round === round).map(({ id, voterId, targetId }) => ({ id, voterId, targetId })),
    seatedIds,
    tiedIds: round > 1 ? tiedIn(votes, round - 1) : [],
    revoted: rounds.includes(round + 1),
  }));
  return fire.length ? [{ votes: fire, seatedIds, tiedIds: [], revoted: false }, ...tables] : tables;
}
