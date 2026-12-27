import { describe, expect, it } from 'vitest';
import { Agent, createSeason, ok, signUp } from '../helpers';

type Player = { id: string; name: string; status: string };
type State = { phase: string; day: number; activePlayers: Player[] };
type Chest = { chest: number; playerId: string; empty: boolean };
type Vote = { voterId: string; targetId: string; round: number };

const state = async (agent: Agent, id: string) => ok<State>(await agent.get(`/api/seasons/${id}/state`));

/** Registra o mínimo de cada fase (um traidor, missão sem escudos, noite sem morte) até chegar em `phase`. */
async function reach(agent: Agent, id: string, phase: string): Promise<State> {
  let s = await state(agent, id);
  for (let step = 0; step < 30 && s.phase !== phase; step++) {
    if (s.phase === 'ROUND_TABLE' && phase === 'ENDGAME_ROUND_TABLE') {
      s = ok<State>(await agent.post(`/api/seasons/${id}/endgame`));
      continue;
    }
    if (s.phase === 'TRAITOR_SELECTION') ok(await agent.post(`/api/seasons/${id}/phase/traitor-selection`).send({ traitorIds: [s.activePlayers[0].id] }));
    if (s.phase === 'MISSION') ok(await agent.post(`/api/seasons/${id}/phase/mission`).send({ prizeEarned: 100, shieldedPlayerIds: [] }), 201);
    if (s.phase === 'TRAITORS_MEETING') ok(await agent.post(`/api/seasons/${id}/phase/traitors-meeting`).send({}), 201);
    s = ok<State>(await agent.post(`/api/seasons/${id}/advance`));
  }
  expect(s.phase).toBe(phase);
  return s;
}

const v = (voter: Player, target: Player, round = 1): Vote => ({ voterId: voter.id, targetId: target.id, round });
const errorOf = async (res: Promise<{ status: number; body: { error?: { message?: string }; message?: string } }>) => {
  const { status, body } = await res;
  expect(status).toBe(422);
  return JSON.stringify(body);
};

describe('Baús do Acaso', () => {
  it('mesa redonda: revotação só entre os empatados e, se o empate persistir, os baús decidem', async () => {
    const { agent } = await signUp('baus');
    const season = await createSeason(agent, 7);
    const id = season.id;
    ok(await agent.post(`/api/seasons/${id}/start`));
    const s = await reach(agent, id, 'ROUND_TABLE');
    const [traitor, ana, bia, caio, dani, edu, fabi] = s.activePlayers;
    const post = (body: object) => agent.post(`/api/seasons/${id}/phase/round-table`).send(body);

    // Ana e Bia empatam com 2 votos; Caio, Dani, Edu, Fabi e o traidor votam na revotação.
    const first = [v(ana, bia), v(bia, ana), v(caio, ana), v(dani, bia), v(edu, fabi), v(fabi, edu), v(traitor, caio)];
    const persisted = [...first, v(caio, ana, 2), v(dani, bia, 2), v(edu, ana, 2), v(fabi, bia, 2)];
    const chests: Chest[] = [
      { chest: 0, playerId: ana.id, empty: false },
      { chest: 1, playerId: bia.id, empty: true },
    ];

    // Regra da revotação: empatado não vota, só empatado recebe voto, e só existe depois de um empate.
    expect(await errorOf(post({ banishedPlayerId: bia.id, votes: [...first, v(ana, bia, 2)] }))).toContain(`${ana.name} empatou e não vota`);
    expect(await errorOf(post({ banishedPlayerId: bia.id, votes: [...first, v(caio, edu, 2)] }))).toMatch(/só .* podem receber votos/);
    const noTie = [v(ana, bia), v(bia, ana), v(caio, ana), v(dani, ana), v(edu, fabi), v(fabi, edu), v(traitor, caio)];
    expect(await errorOf(post({ banishedPlayerId: ana.id, votes: [...noTie, v(caio, ana, 2)] }))).toMatch(/depois de um empate/);

    // Baús só quando o empate persiste, com um baú por empatado e o vazio com o banido.
    const decided = [...first, v(caio, ana, 2), v(dani, ana, 2), v(edu, bia, 2)];
    expect(await errorOf(post({ banishedPlayerId: ana.id, votes: decided, chests: [{ ...chests[0], empty: true }, { ...chests[1], empty: false }] }))).toMatch(/persistiu/);
    expect(await errorOf(post({ banishedPlayerId: bia.id, votes: first, chests }))).toMatch(/persistiu/);
    expect(await errorOf(post({ banishedPlayerId: bia.id, votes: persisted, chests: [chests[1]] }))).toMatch(/um baú para cada/);
    expect(await errorOf(post({ banishedPlayerId: bia.id, votes: persisted, chests: [chests[0], { ...chests[1], playerId: caio.id }] }))).toMatch(/só os empatados/);
    expect(await errorOf(post({ banishedPlayerId: ana.id, votes: persisted, chests }))).toMatch(/baú vazio/);
    expect(await errorOf(post({ banishedPlayerId: bia.id, votes: persisted, chests: [chests[0], { ...chests[1], chest: 0 }] }))).toMatch(/único jogador/);

    const table = ok(await post({ banishedPlayerId: bia.id, votes: persisted, chests }), 201);
    expect(table.banishedPlayerId).toBe(bia.id);
    expect(table.revealedRole).toBe('FAITHFUL');
    expect(table.chests.map(({ chest, playerId, empty }: Chest) => ({ chest, playerId, empty }))).toEqual(chests);

    // "Voltar" desfaz a mesa e os baús; registrar de novo funciona.
    ok(await agent.post(`/api/seasons/${id}/back`));
    expect(ok(await agent.get(`/api/seasons/${id}/history`)).days.at(-1).roundTables).toEqual([]);
    expect((await state(agent, id)).activePlayers.map((p) => p.id)).toContain(bia.id);
    ok(await post({ banishedPlayerId: bia.id, votes: persisted, chests }), 201);

    const history = ok(await agent.get(`/api/seasons/${id}/history`));
    const recorded = history.days.at(-1).roundTables[0];
    expect(recorded.chests.map(({ chest, playerId, empty }: Chest) => ({ chest, playerId, empty }))).toEqual(chests);
    expect(history.players.find((p: Player) => p.id === bia.id).status).toBe('BANISHED');

    // O escudo do baú vale só para o desempate: Ana pode ser assassinada na mesma noite.
    ok(await agent.post(`/api/seasons/${id}/advance`));
    const meeting = ok(await agent.post(`/api/seasons/${id}/phase/traitors-meeting`).send({ murderTargetId: ana.id }), 201);
    expect(meeting.murder.outcome).toBe('SUCCESS');
  });

  it('mesa final: todos empatados, ninguém vota de novo e os baús decidem entre todos', async () => {
    const { agent } = await signUp('bausfinal');
    const season = await createSeason(agent, 4);
    const id = season.id;
    ok(await agent.post(`/api/seasons/${id}/start`));
    const s = await reach(agent, id, 'ENDGAME_ROUND_TABLE');
    const players = s.activePlayers;
    expect(players).toHaveLength(4);
    const post = (body: object) => agent.post(`/api/seasons/${id}/phase/endgame-round-table`).send(body);
    const banishAgain = players.map((p) => ({ voterId: p.id, choice: 'BANISH_AGAIN' }));
    // cada um vota no próximo: os quatro empatam com um voto
    const cycle = players.map((p, i) => v(p, players[(i + 1) % players.length]));
    const chests = players.map((p, i) => ({ chest: i, playerId: p.id, empty: i === 2 }));

    expect(await errorOf(post({ endgameVotes: banishAgain, banishedPlayerId: players[2].id, votes: [...cycle, v(players[0], players[1], 2)], chests }))).toMatch(/empatou e não vota/);
    expect(await errorOf(post({ endgameVotes: players.map((p) => ({ voterId: p.id, choice: 'END_GAME' })), chests }))).toMatch(/ninguém é banido/);

    const table = ok(await post({ endgameVotes: banishAgain, banishedPlayerId: players[2].id, votes: cycle, chests }), 201);
    expect(table.banishedPlayerId).toBe(players[2].id);
    expect(table.chests).toHaveLength(4);
    expect(table.chests.filter((c: Chest) => c.empty).map((c: Chest) => c.playerId)).toEqual([players[2].id]);
  });
});
