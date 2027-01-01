import { gatherBallots, type Ballot } from './ballots';
import { tellsBanishment } from './departures';
import type { GamePhase } from './enums';
import type { SimulationEventRecord } from './models';

interface Span {
  /** Que parte da história é o ato: da linha `from` até antes da `to`. */
  from: number;
  to: number;
}

/** Uma rodada de votos, do primeiro ao último. */
export interface VotesAct extends Span {
  kind: 'VOTES';
  ballot: Ballot;
}

/** Alguém deixa a mesa. */
export interface BanishmentAct extends Span {
  kind: 'BANISHMENT';
  event: SimulationEventRecord;
  /** Na reta final, a mesa não fica sabendo o papel. */
  secret: boolean;
  lastWords?: SimulationEventRecord;
}

/** O que a mesa mostra como cena: a história para até ela acabar. */
export type Act = VotesAct | BanishmentAct;

const TABLES: readonly GamePhase[] = ['ROUND_TABLE', 'ENDGAME_ROUND_TABLE'];

/** As últimas palavras são narradas depois da saída (ver SimulationEngine.lastWords no backend). */
const LAST_WORDS = /^(Nas últimas palavras|Antes de sair), \{user\}/;

function banishmentAt(story: readonly SimulationEventRecord[], from: number): BanishmentAct {
  const event = story[from];
  const lastWords = story.find((e, i) => i > from && e.playerIds[0] === event.playerIds[0] && LAST_WORDS.test(e.text));
  return { kind: 'BANISHMENT', from, to: from + 1, event, secret: event.kind !== 'REVEAL', lastWords };
}

/** Os atos de uma mesa, na ordem: cada rodada de votos e cada banimento. */
export function actsOf(story: readonly SimulationEventRecord[], phase: GamePhase | null): Act[] {
  if (!phase || !TABLES.includes(phase)) return [];
  const votes = gatherBallots(story).flatMap(({ ballot }): Act[] => (ballot ? [{ kind: 'VOTES', from: ballot.from, to: ballot.to, ballot }] : []));
  const exits = story.flatMap((event, i) => (tellsBanishment(event) ? [banishmentAt(story, i)] : []));
  return [...votes, ...exits].sort((a, b) => a.from - b.from);
}
