import { fireChoiceLabel, isFire, leadersIn, type Ballot, type CastVote } from '../../../domain/ballots';
import { joinNames, plural } from '../../../lib/text';
import { AFTER_NAME, BEFORE_NAME, BEFORE_VOTES, TURNING } from './timing';

/** Onde está a contagem dos votos de uma rodada. */
export interface Count {
  /** Os votos que a mesa já leu. */
  told: CastVote[];
  /** O voto de agora: alguém está de pé, com a lousa na mão. */
  turn?: CastVote;
  /** A lousa dele está virando para a mesa. */
  turning: boolean;
  /** O nome está à vista, e a mesa já leu. */
  read: boolean;
  ended: boolean;
}

/** O que a lousa mostra. */
export interface Slate {
  text: string;
  detail?: string;
}

type NameOf = (playerId: string) => string;

/** Cada voto são três passos: quem vota se levanta, a lousa vira e a mesa lê o nome. */
const VOTE = [BEFORE_NAME, TURNING, AFTER_NAME];

/** Os tempos da contagem, passo a passo. */
export const waitsOf = (votes: readonly CastVote[]): number[] => [BEFORE_VOTES, ...votes.flatMap(() => VOTE)];

export function countAt(votes: readonly CastVote[], step: number): Count {
  const told = votes.slice(0, Math.floor(step / VOTE.length));
  if (step > votes.length * VOTE.length) return { told, turning: false, read: false, ended: true };
  const turn = votes[Math.ceil(step / VOTE.length) - 1];
  const part = step % VOTE.length;
  return { told, turn, turning: part === 2, read: !!turn && part === 0, ended: false };
}

/** Não entrega que vai haver um empate: isso a mesa só descobre no fim. */
export function countTitle(ballot: Ballot, nameOf: NameOf): string {
  if (isFire(ballot)) return 'O Fogo da Verdade';
  return ballot.tiedIds.length ? `Revotação entre ${joinNames(ballot.tiedIds.map(nameOf))}` : 'A votação';
}

function openingOf(ballot: Ballot, nameOf: NameOf): string {
  if (isFire(ballot)) return 'Para encerrar o jogo, todos precisam concordar.';
  if (ballot.tiedIds.length) return `Nova votação: agora só ${joinNames(ballot.tiedIds.map(nameOf))} podem receber votos.`;
  return 'Um a um, os nomes são escritos e revelados.';
}

interface Outcome {
  slate: Slate;
  caption: string;
}

/** Como a rodada terminou. */
function outcomeOf(votes: readonly CastVote[], nameOf: NameOf): Outcome {
  if (isFire({ votes })) {
    return votes.every((v) => v.choice === 'END_GAME')
      ? { slate: { text: 'Unanimidade' }, caption: 'Unanimidade: todos querem encerrar o jogo.' }
      : { slate: { text: 'Sem unanimidade' }, caption: 'Sem unanimidade: alguém ainda vai deixar a mesa.' };
  }
  const leaders = leadersIn(votes);
  const received = plural(votes.filter((v) => v.targetId === leaders[0]).length, 'voto', 'votos');
  const names = joinNames(leaders.map(nameOf));
  return leaders.length > 1
    ? { slate: { text: 'Empate', detail: `${received} cada` }, caption: `Empate entre ${names}, com ${received} cada.` }
    : { slate: { text: names, detail: received }, caption: `Mais votado(a): ${names}, com ${received}.` };
}

/** A legenda de agora. Enquanto a mesa não lê o nome, a frase para no meio. */
export function countCaption(ballot: Ballot, { told, turn, read, ended }: Count, nameOf: NameOf): string {
  if (ended) return outcomeOf(told, nameOf).caption;
  if (!turn) return openingOf(ballot, nameOf);
  const { targetId, choice } = turn;
  const said = `${nameOf(turn.voterId)} ${targetId ? 'votou em' : 'jogou no fogo'}`;
  if (!read) return `${said}...`;
  return targetId ? `${said} ${nameOf(targetId)}.` : `${said}: ${fireChoiceLabel[choice!]}.`;
}

/** O que está escrito na lousa. Enquanto ela não vira, nem o texto existe. */
export function slateOf({ told, turn, turning, read, ended }: Count, nameOf: NameOf): Slate | null {
  if (ended) return outcomeOf(told, nameOf).slate;
  if (!turn || !(turning || read)) return null;
  return { text: turn.targetId ? nameOf(turn.targetId) : fireChoiceLabel[turn.choice!] };
}
