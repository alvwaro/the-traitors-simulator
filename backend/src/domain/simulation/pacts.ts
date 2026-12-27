import { RelationshipMatrix } from './RelationshipMatrix';
import { chance, clamp, Rng } from './random';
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
 * de ao menos mais uma pessoa; ninguém está em dois. O jogador nunca é chamado aqui (o convite a ele vem antes).
 */
export function formPacts(rng: Rng, matrix: RelationshipMatrix, players: readonly SimPlayer[], humanId?: string, feuds: readonly Feud[] = []): VotePact[] {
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
    const members = npcs.filter((m) => m.id !== leader.id && m.id !== target.id && !busy.has(m.id) && joins(rng, matrix, m, leader, target)).slice(0, 3);
    if (!members.length) continue;
    pacts.push({ leaderId: leader.id, memberIds: members.map((m) => m.id), targetId: target.id });
    for (const id of [leader.id, ...members.map((m) => m.id)]) busy.add(id);
  }
  return pacts;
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
