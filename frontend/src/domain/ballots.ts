import { countVotes, leadersOf } from '@traitors/shared';
import type { RenderedEvent } from './events';
import type { Player } from './models';

/** Um voto narrado e o que a mesa comentou logo depois dele, antes do voto seguinte. */
export interface NarratedVote {
  item: RenderedEvent;
  notes: RenderedEvent[];
}

/** Uma rodada de votos inteira, na ordem em que a mesa ouviu. */
export interface Ballot {
  votes: NarratedVote[];
  /** As escolhas do Fogo da Verdade: ninguém recebe voto. */
  fire: boolean;
  /** Revotação: os empatados da rodada anterior, os únicos que recebem votos. */
  tied: Player[];
  /** Deu empate, e a mesa votou de novo. */
  revoted: boolean;
}

export interface Score {
  player: Player;
  votes: number;
}

/** Um pedaço da história: uma rodada de votos ou um acontecimento qualquer. */
export type StoryPiece = { ballot: Ballot; item?: undefined } | { ballot?: undefined; item: RenderedEvent };

/** Quantos votos cada um recebeu na rodada, do mais votado ao menos. */
export function scoresOf(votes: readonly NarratedVote[]): Score[] {
  const targets = votes.flatMap(({ item }) => item.players.slice(1, 2));
  const byId = new Map(targets.map((p) => [p.id, p]));
  return [...countVotes(targets.map((p) => p.id))].map(([id, count]) => ({ player: byId.get(id)!, votes: count })).sort((a, b) => b.votes - a.votes);
}

/** Os mais votados da rodada (mais de um: empate). */
export function leadersIn(scores: readonly Score[]): Player[] {
  const ids = leadersOf(new Map(scores.map(({ player, votes }) => [player.id, votes])));
  return scores.flatMap(({ player }) => (ids.includes(player.id) ? [player] : []));
}

const isFireChoice = (item: RenderedEvent) => item.players.length < 2;

/** O voto é da mesma rodada? Quem vota de novo já está na revotação, e as escolhas no fogo são outra conta. */
function belongsTo(ballot: Ballot, item: RenderedEvent): boolean {
  return ballot.fire === isFireChoice(item) && !ballot.votes.some((v) => v.item.players[0]?.id === item.players[0]?.id);
}

/**
 * A história com cada rodada de votos num quadro só. O que se comenta entre um voto e outro (uma aliança rompida, uma
 * acusação que não virou voto) fica junto do voto: partido em pedaços, o quadro mostraria um placar incompleto.
 */
export function gatherBallots(items: readonly RenderedEvent[]): StoryPiece[] {
  const pieces: StoryPiece[] = [];
  let ballot: Ballot | undefined;
  let sinceVote: RenderedEvent[] = [];
  for (const item of items) {
    if (item.event.kind !== 'VOTE') {
      pieces.push({ item });
      sinceVote.push(item);
      continue;
    }
    if (ballot && belongsTo(ballot, item)) {
      pieces.length -= sinceVote.length;
      ballot.votes.at(-1)!.notes = sinceVote;
      ballot.votes.push({ item, notes: [] });
    } else {
      const fire = isFireChoice(item);
      const first = ballot && !ballot.fire && !fire ? ballot : undefined;
      if (first) first.revoted = true;
      ballot = { votes: [{ item, notes: [] }], fire, tied: first ? leadersIn(scoresOf(first.votes)) : [], revoted: false };
      pieces.push({ ballot });
    }
    sinceVote = [];
  }
  return pieces;
}
