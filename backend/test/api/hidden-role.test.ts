import { describe, expect, it } from 'vitest';
import { Agent, createSeason, ok, signUp } from '../helpers';

type Player = { id: string; name: string; role: string; status: string; roleHidden?: boolean };
type State = { phase: string; day: number; activePlayers: Player[]; eliminatedPlayers: Player[] };
type Table = { kind: string; banishedPlayerId: string | null; revealedRole: string | null; roleKeptSecret?: boolean };
type History = { players: Player[]; days: { roundTables: Table[] }[] };

const state = async (agent: Agent, id: string) => ok<State>(await agent.get(`/api/seasons/${id}/state`));
const history = async (agent: Agent, id: string) => ok<History>(await agent.get(`/api/seasons/${id}/history`));
const tables = (h: History) => h.days.flatMap((d) => d.roundTables);
const playerIn = (h: History, id: string) => h.players.find((p) => p.id === id)!;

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

describe('banimento sem revelar o papel (temporada manual)', () => {
  it('mesa redonda: a mesa não fica sabendo o papel e o "voltar" desfaz junto', async () => {
    const { agent } = await signUp('segredo');
    const id = (await createSeason(agent, 6)).id;
    ok(await agent.post(`/api/seasons/${id}/start`));
    const s = await reach(agent, id, 'ROUND_TABLE');
    const traitor = s.activePlayers[0];
    const post = (body: object) => agent.post(`/api/seasons/${id}/phase/round-table`).send(body);

    // O traidor sai sem revelar: a resposta não entrega o papel.
    const table = ok<Table>(await post({ banishedPlayerId: traitor.id, revealRole: false }), 201);
    expect(table.revealedRole).toBeNull();

    // Quem administra a temporada sabe o papel, com o aviso de que a mesa não soube.
    const out = (await state(agent, id)).eliminatedPlayers.find((p) => p.id === traitor.id)!;
    expect(out).toMatchObject({ status: 'BANISHED', role: 'TRAITOR', roleHidden: true });
    let h = await history(agent, id);
    expect(tables(h).at(-1)!.revealedRole).toBeNull();
    expect(playerIn(h, traitor.id).roleHidden).toBe(true);

    // "Voltar" devolve o banido à mesa e esquece o segredo; sem a opção, o papel é revelado como sempre.
    ok(await agent.post(`/api/seasons/${id}/back`));
    expect((await state(agent, id)).activePlayers.find((p) => p.id === traitor.id)?.roleHidden).toBeUndefined();
    expect(ok<Table>(await post({ banishedPlayerId: traitor.id }), 201).revealedRole).toBe('TRAITOR');
    h = await history(agent, id);
    expect(tables(h).at(-1)!.revealedRole).toBe('TRAITOR');
    expect(playerIn(h, traitor.id).roleHidden).toBeUndefined();
  });

  it('mesa final: quem sai sem revelar só tem o papel conhecido no fim do jogo', async () => {
    const { agent } = await signUp('segredofinal');
    const id = (await createSeason(agent, 5)).id;
    ok(await agent.post(`/api/seasons/${id}/start`));
    const s = await reach(agent, id, 'ENDGAME_ROUND_TABLE');
    const [first, ...rest] = s.activePlayers;
    const post = (body: object) => agent.post(`/api/seasons/${id}/phase/endgame-round-table`).send(body);

    const choices = (players: Player[], banish: Player | null) =>
      players.map((p) => ({ voterId: p.id, choice: p.id === banish?.id ? 'BANISH_AGAIN' : 'END_GAME' }));
    const out = rest[0];
    const round = ok<Table>(await post({ endgameVotes: choices(s.activePlayers, out), banishedPlayerId: out.id, revealRole: false }), 201);
    expect(round.revealedRole).toBeNull();
    expect(playerIn(await history(agent, id), out.id).roleHidden).toBe(true);

    // Unanimidade e a revelação final: o segredo acaba e a crônica mostra o papel.
    ok(await post({ endgameVotes: choices([first, ...rest.slice(1)], null) }), 201);
    expect(ok<State>(await agent.post(`/api/seasons/${id}/advance`)).phase).toBe('FINALE');
    const h = await history(agent, id);
    // O papel já aparece, mas o registro ainda diz que ele(a) saiu em segredo (a cena da revelação final conta isso).
    expect(tables(h).find((t) => t.banishedPlayerId === out.id)).toMatchObject({ revealedRole: out.role, roleKeptSecret: true });
    expect(tables(h).filter((t) => t.roleKeptSecret)).toHaveLength(1);
    expect(playerIn(h, out.id).roleHidden).toBeUndefined();
  });
});
