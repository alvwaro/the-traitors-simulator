import { PhraseTone, SimulationEventKind } from '../enums';
import { SimVote } from './decisions';
import { NarratedEvent } from './narration';
import { FeelingDelta, RelationshipMatrix } from './RelationshipMatrix';
import { chance, clamp, Rng } from './random';
import { token, tokenList } from './tokens';
import { isTraitor, SimPlayer } from './traits';

/**
 * Combinados de voto: alguém com um alvo forte (desconfiança, ódio, inimizade mortal; para o traidor, o fiel
 * que mais o ameaça) junta quem confia nele para votar junto. Quem entra no combinado vota no alvo de verdade
 * (quase sempre); quem fura é notado.
 */
export interface VotePact {
  leaderId: string;
  memberIds: string[];
  targetId: string;
  /** O jogador aceitou votar junto (combinado feito antes da mesa). */
  withHuman?: boolean;
}

/** Inimizade mortal: `aId` odeia `bId` a ponto de jurar tirá-lo(a) do jogo. */
export interface Feud {
  aId: string;
  bId: string;
  day: number;
}

/** A partir de quanto ódio vira inimizade mortal. */
export const FEUD_HATRED = 80;
/** Força mínima do motivo para alguém puxar um combinado de voto. */
const PACT_STRENGTH = 62;

const feudWith = (feuds: readonly Feud[], aId: string, bId: string) => feuds.some((f) => f.aId === aId && f.bId === bId);

/** Em quem `leader` quer juntar votos hoje, e com que força (nunca num aliado dele, nunca num parceiro de torre). */
export function pactTarget(
  matrix: RelationshipMatrix,
  leader: SimPlayer,
  candidates: readonly SimPlayer[],
  feuds: readonly Feud[] = [],
): { target: SimPlayer; strength: number } | null {
  let best: { target: SimPlayer; strength: number } | null = null;
  for (const c of candidates) {
    if (c.id === leader.id || matrix.isAllied(leader.id, c.id)) continue;
    const f = matrix.get(leader.id, c.id);
    let strength: number;
    if (isTraitor(leader)) {
      if (isTraitor(c)) continue;
      strength = matrix.suspicion(c.id, leader.id) * 0.8 + f.hatred * 0.5;
    } else {
      strength = (100 - f.trust) * 0.7 + f.hatred * 0.6;
    }
    if (feudWith(feuds, leader.id, c.id)) strength += 25;
    if (strength >= PACT_STRENGTH && (!best || strength > best.strength)) best = { target: c, strength };
  }
  return best;
}

/** `member` topa votar com `leader` em `target`? Pesa a confiança no líder e o que ele mesmo pensa do alvo. */
function joins(rng: Rng, matrix: RelationshipMatrix, member: SimPlayer, leader: SimPlayer, target: SimPlayer): boolean {
  const toLeader = matrix.get(member.id, leader.id);
  const toTarget = matrix.get(member.id, target.id);
  if (toLeader.trust < 55 || toLeader.liking < 45 || toTarget.allied || toTarget.liking >= 60) return false;
  if (isTraitor(member) && isTraitor(target)) return false;
  const odds = clamp((toLeader.trust / 100) * 0.6 + matrix.suspicion(member.id, target.id) / 200 + (toLeader.allied ? 0.2 : 0), 0.1, 0.9);
  return chance(rng, odds);
}

/**
 * Os combinados desta mesa: os de motivo mais forte primeiro (até 2; 3 com a mesa cheia). Cada um precisa
 * de ao menos mais uma pessoa; ninguém está em dois. O jogador nunca é chamado aqui (o convite a ele vem antes),
 * e quem já deu a palavra a ele (`promisedId`) não entra no combinado de outra pessoa.
 */
export function formPacts(
  rng: Rng,
  matrix: RelationshipMatrix,
  players: readonly SimPlayer[],
  humanId?: string,
  feuds: readonly Feud[] = [],
  promisedId?: string,
): VotePact[] {
  const npcs = players.filter((p) => p.id !== humanId);
  const busy = new Set<string>();
  const pacts: VotePact[] = [];
  const leaders = npcs
    .map((p) => ({ p, plan: pactTarget(matrix, p, players, feuds) }))
    .filter((x) => x.plan)
    .sort((a, b) => b.plan!.strength + b.p.traits.influence * 0.2 - (a.plan!.strength + a.p.traits.influence * 0.2));
  const max = players.length >= 12 ? 3 : 2;
  for (const { p: leader, plan } of leaders) {
    if (pacts.length >= max || busy.has(leader.id)) continue;
    const target = plan!.target;
    const taken = (id: string) => busy.has(id) || id === leader.id || id === target.id || id === promisedId;
    const members = npcs.filter((m) => !taken(m.id) && joins(rng, matrix, m, leader, target)).slice(0, 3);
    if (!members.length) continue;
    pacts.push({ leaderId: leader.id, memberIds: members.map((m) => m.id), targetId: target.id });
    for (const id of [leader.id, ...members.map((m) => m.id)]) busy.add(id);
  }
  return pacts;
}

// ------------------------------------------------------------------ a cobrança, depois dos votos

/** O que quem cumpriu a palavra passa a sentir por quem furou. */
const BROKEN_WORD: FeelingDelta = { trust: -15, hatred: 10, liking: -6 };
/** O jogador que fura com quem o chamou perde um pouco mais de confiança. */
const PLAYER_BROKEN_WORD: FeelingDelta = { ...BROKEN_WORD, trust: -18 };

/** Quem cumpriu o combinado não esquece quem furou (os rancorosos, menos ainda). */
export function resent(matrix: RelationshipMatrix, loyal: SimPlayer, breaker: SimPlayer, feeling = BROKEN_WORD): void {
  matrix.adjust(loyal.id, breaker.id, feeling, 0.6 + loyal.traits.grudge / 125);
}

/** Um combinado e o que cada um escreveu na primeira rodada. */
interface Deal {
  matrix: RelationshipMatrix;
  leader: SimPlayer;
  target: SimPlayer;
  voteOf: (p: SimPlayer) => SimPlayer;
  kept: (p: SimPlayer) => boolean;
}

/** Só quem está no combinado fica sabendo de como ele terminou. */
function told(kind: SimulationEventKind, tone: PhraseTone, text: string, players: readonly SimPlayer[]): NarratedEvent {
  return { kind, tone, text, playerIds: players.map((p) => p.id), isPrivate: true };
}

const betrayal = (text: string, players: readonly SimPlayer[]) => told(SimulationEventKind.BETRAYAL, PhraseTone.CONFLICT, text, players);

/** Quem puxou e quem entrou furaram: ninguém tem do que reclamar. */
function nobodyKept({ leader, target }: Deal, partners: readonly SimPlayer[]): NarratedEvent {
  const none = partners.length > 1 ? 'nenhum deles' : 'nenhum dos dois';
  return betrayal(`O combinado de {user} com ${tokenList(partners.length, 1)} ficou só na conversa: ${none} votou em ${token(partners.length + 1)}.`, [leader, ...partners, target]);
}

/** A conta entre quem puxou o combinado e quem entrou nele. */
function settleMembers(deal: Deal, members: readonly SimPlayer[]): NarratedEvent[] {
  const { matrix, leader, target, kept } = deal;
  const loyal = members.filter(kept);
  if (kept(leader)) {
    const broke = members.filter((m) => !kept(m));
    for (const member of loyal) matrix.adjust(leader.id, member.id, { trust: 4, liking: 2 });
    for (const member of broke) resent(matrix, leader, member);
    return broke.map((member) => betrayal('{user} furou o combinado com {user1}: não votou em {user2}.', [member, leader, target]));
  }
  if (!loyal.length) return members.length ? [nobodyKept(deal, members)] : [];
  for (const member of loyal) resent(matrix, member, leader);
  return [betrayal(`{user} furou o próprio combinado com ${tokenList(loyal.length, 1)}: não votou em ${token(loyal.length + 1)}.`, [leader, ...loyal, target])];
}

/** A conta entre quem chamou e o jogador. */
function settlePlayer(deal: Deal, human: SimPlayer): NarratedEvent {
  const { matrix, leader, target, voteOf, kept } = deal;
  if (kept(leader) && kept(human)) {
    matrix.adjust(leader.id, human.id, { trust: 6, liking: 4 });
    return told(SimulationEventKind.ALLIANCE, PhraseTone.ALLIANCE, '{user} e {user1} votaram juntos em {user2}, como tinham combinado.', [leader, human, target]);
  }
  if (kept(leader)) {
    resent(matrix, leader, human, PLAYER_BROKEN_WORD);
    return betrayal('{user} viu que {user1} não votou em {user2}, como tinham combinado. Não vai esquecer.', [leader, human, target]);
  }
  if (kept(human)) {
    resent(matrix, human, leader);
    return betrayal('{user} furou o próprio combinado com {user1}: o voto era {user2}, mas na hora escreveu o nome de {user3}.', [leader, human, target, voteOf(leader)]);
  }
  return nobodyKept(deal, [human]);
}

export interface PactSettlement {
  matrix: RelationshipMatrix;
  pact: VotePact;
  votes: readonly SimVote[];
  byId: ReadonlyMap<string, SimPlayer>;
  /** O jogador, se ainda está à mesa. */
  human?: SimPlayer;
}

/**
 * Depois dos votos, o combinado é cobrado pelo que cada um escreveu na primeira rodada. Só quem cumpriu reclama:
 * quem puxou cobra quem não votou junto e, se foi ele(a) quem escreveu outro nome, é cobrado(a) do mesmo jeito.
 */
export function settlePact({ matrix, pact, votes, byId, human }: PactSettlement): NarratedEvent[] {
  const person = (id: string) => byId.get(id)!;
  const written = new Map(votes.filter((v) => v.round === 1).map((v) => [v.voterId, person(v.targetId)]));
  const target = person(pact.targetId);
  const voteOf = (p: SimPlayer) => written.get(p.id)!;
  const deal: Deal = { matrix, leader: person(pact.leaderId), target, voteOf, kept: (p) => voteOf(p) === target };
  const events = settleMembers(deal, pact.memberIds.map(person));
  if (pact.withHuman && human) events.push(settlePlayer(deal, human));
  return events;
}

/** Quem cumpriu o combinado e em quem votou: se der empate, repete o nome na revotação. */
export function keptVotes({ leaderId, memberIds, targetId }: VotePact, votes: readonly SimVote[]): [voterId: string, targetId: string][] {
  const partners = [leaderId, ...memberIds];
  return votes.filter((v) => v.round === 1 && v.targetId === targetId && partners.includes(v.voterId)).map((v) => [v.voterId, v.targetId]);
}

/** Quem acabou de passar do ponto: ódio mortal que ainda não tinha sido declarado (um por vez). */
export function newFeud(matrix: RelationshipMatrix, players: readonly SimPlayer[], feuds: readonly Feud[]): { a: SimPlayer; b: SimPlayer } | null {
  let best: { a: SimPlayer; b: SimPlayer; hatred: number } | null = null;
  for (const a of players) {
    for (const b of players) {
      if (a.id === b.id || feudWith(feuds, a.id, b.id)) continue;
      const hatred = matrix.get(a.id, b.id).hatred;
      if (hatred >= FEUD_HATRED && (!best || hatred > best.hatred)) best = { a, b, hatred };
    }
  }
  return best ? { a: best.a, b: best.b } : null;
}
