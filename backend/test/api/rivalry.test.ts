import { RIVALRY_PLAYS } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { createSeason, dynamicsWith, ok, signUp } from '../helpers';
import { decisionFor, getState, picker, State } from '../player-bot';

type Agent = Awaited<ReturnType<typeof signUp>>['agent'];
type Event = { kind: string; phase: string; text: string; playerIds: string[]; isPrivate?: boolean };

const historyOf = async (agent: Agent, id: string) => ok<{ days: { events: Event[]; roundTables: { votes: { voterId: string; targetId: string; round: number }[] }[] }[] }>(await agent.get(`/api/seasons/${id}/history`));
const tableOf = async (agent: Agent, id: string) => (await historyOf(agent, id)).days.at(-1)!.events.filter((e) => e.phase === 'ROUND_TABLE');

/**
 * Joga, sem conversar, até a primeira mesa redonda com o embate aberto. O jogador pode sair antes dela (é sorteio): aí,
 * outra temporada.
 */
async function untilRivalry(agent: Agent, extra: Record<string, unknown> = {}): Promise<{ id: string; state: State }> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const season = await createSeason(agent, 11, {
      mode: 'PLAYER',
      human: { name: 'Eu' },
      interactionLimit: 2,
      plan: { dynamics: dynamicsWith({ RIVALRY: { chance: 100 }, WITHDRAWALS: false }) },
      ...extra,
    });
    const id: string = season.id;
    ok(await agent.post(`/api/seasons/${id}/start`));
    const pick = picker(40 + attempt);
    for (let step = 0; step < 60; step++) {
      const state = await getState(agent, id);
      const me = state.player!;
      if (!me.isActive) break;
      if (me.need === 'RIVALRY') return { id, state };
      if (me.need || me.pendingOffer) ok(await agent.post(`/api/seasons/${id}/simulate`).send({ decision: decisionFor(state, me, pick) }));
      else if (me.moment?.next) ok(await agent.post(`/api/seasons/${id}/moment`));
      else ok(await agent.post(`/api/seasons/${id}/${state.phaseSimulated ? 'advance' : 'simulate'}`).send({}));
    }
  }
  throw new Error('o jogador não chegou à mesa');
}

describe('Rivalidade Mortal no modo Jogador', () => {
  it('a mesa abre com os dois nomes, espera a palavra do jogador e só então pede o voto', async () => {
    const { agent } = await signUp('embate');
    const { id, state } = await untilRivalry(agent);
    const say = (body: Record<string, unknown>) => agent.post(`/api/seasons/${id}/rivalry`).send(body);
    const me = state.player!;
    expect(state.phaseSimulated).toBe(false);
    expect(me).toMatchObject({ need: 'RIVALRY', canTalk: false, moment: { key: 'TABLE', next: null }, rivalry: { playsLeft: RIVALRY_PLAYS, used: [], declaredId: null } });
    const names = me.rivalry!.ids;
    expect(names).toHaveLength(2);

    const opened = await tableOf(agent, id);
    expect(opened.find((e) => e.kind === 'RIVALRY')!.playerIds).toEqual(names);
    expect(opened.some((e) => e.kind === 'VOTE')).toBe(false);
    // Nada do que está guardado (o que cada um disse e em quem pensa em votar) chega à tela.
    expect((state.season as unknown as { simState: object }).simState).toEqual({});
    expect((await agent.post(`/api/seasons/${id}/advance`)).status).toBe(422);
    expect((await agent.post(`/api/seasons/${id}/interactions`).send({ targetId: names[0], action: 'JOKE' })).status).toBe(422);

    // O que não dá para dizer.
    const target = names.find((n) => n !== me.playerId)!;
    const outsider = state.activePlayers.find((p) => p.id !== me.playerId && !names.includes(p.id))!.id;
    expect((await say({ move: 'DECLARE', targetId: outsider })).body.message).toBe('Escolha um dos dois nomes do embate');
    expect((await say({ move: 'DECLARE' })).status).toBe(422);
    expect((await say({ move: 'PRESSURE', targetId: me.playerId })).status).toBe(422);
    for (const swapId of [undefined, me.playerId, target]) expect((await say({ move: 'SWAP', targetId: target, swapId })).body.message).toMatch(/quem entra no lugar/);
    expect((await say({ move: 'GRITAR' })).status).toBe(400);
    expect((await getState(agent, id)).player!.rivalry!.used).toEqual([]);

    const declared = ok<State>(await say({ move: 'DECLARE', targetId: target })).player!;
    expect(declared).toMatchObject({ need: 'RIVALRY', rivalry: { ids: names, playsLeft: RIVALRY_PLAYS - 1, used: ['DECLARE'], declaredId: target } });
    expect((await say({ move: 'DECLARE', targetId: target })).body.message).toBe('Você já disse isso nesta mesa');

    const swapped = ok<State>(await say({ move: 'SWAP', targetId: target, swapId: outsider })).player!;
    expect(swapped).toMatchObject({ need: 'VOTE', canTalk: true, interactionsLeft: 2, rivalry: { playsLeft: 0, used: ['DECLARE', 'SWAP'] } });
    const now = swapped.rivalry!.ids;
    expect(new Set(now).size).toBe(2);
    expect((await say({ move: 'CALM' })).body.message).toBe('Nenhum embate espera a sua palavra agora');
    expect((await agent.post(`/api/seasons/${id}/simulate`).send({})).body.message).toBe('Escolha em quem você vota');

    const voted = ok<State>(await agent.post(`/api/seasons/${id}/simulate`).send({ decision: { voteTargetId: now.find((n) => n !== me.playerId) } }));
    expect(voted.player!.rivalry).toBeNull();
    const table = await tableOf(agent, id);
    expect(table.filter((e) => e.text.includes('se sentam à mesa redonda'))).toHaveLength(1);
    const at = (kind: string) => table.findIndex((e) => e.kind === kind);
    expect(at('MOMENT')).toBeLessThan(at('CLASH'));
    expect(at('CLASH')).toBeLessThan(at('RIVALRY'));
    expect(at('RIVALRY')).toBeLessThan(at('VOTE'));
    const others = table.filter((e) => e.kind === 'VOTE' && e.playerIds[0] !== me.playerId);
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((e) => now.includes(e.playerIds[1]))).toBe(true);
  });

  it('dá para votar sem dizer nada, ou ficar em silêncio antes; sem a dinâmica, a mesa vai direto ao voto', async () => {
    const { agent } = await signUp('calado');
    const direct = await untilRivalry(agent);
    const [name] = direct.state.player!.rivalry!.ids.filter((id) => id !== direct.state.player!.playerId);
    const after = ok<State>(await agent.post(`/api/seasons/${direct.id}/simulate`).send({ decision: { voteTargetId: name } }));
    expect((await tableOf(agent, direct.id)).some((e) => e.kind === 'VOTE')).toBe(true);
    // A mesa pode parar de novo pelo jogador (empate, baú ou perdão); senão, acabou.
    if (!after.player!.need) expect(after.phaseSimulated).toBe(true);

    const quiet = await untilRivalry(agent);
    const silent = ok<State>(await agent.post(`/api/seasons/${quiet.id}/rivalry`).send({ move: 'SILENCE' })).player!;
    expect(silent).toMatchObject({ need: 'VOTE', canTalk: true, rivalry: { playsLeft: 0, used: ['SILENCE'] } });

    const off = await createSeason(agent, 11, { mode: 'PLAYER', human: { name: 'Eu' }, plan: { dynamics: dynamicsWith({ RIVALRY: false }) } });
    ok(await agent.post(`/api/seasons/${off.id}/start`));
    expect((await agent.post(`/api/seasons/${off.id}/rivalry`).send({ move: 'SILENCE' })).body.message).toBe('Nenhum embate espera a sua palavra agora');
  });

  it('se o jogador desiste no meio do embate, a noite continua sem ele', async () => {
    const { agent } = await signUp('desiste');
    const { id, state } = await untilRivalry(agent);
    ok(await agent.post(`/api/seasons/${id}/players/${state.player!.playerId}/withdraw`));
    const watching = await getState(agent, id);
    expect(watching.phaseSimulated).toBe(false);
    ok(await agent.post(`/api/seasons/${id}/simulate`).send({}));
    const table = await tableOf(agent, id);
    expect(table.filter((e) => e.text.includes('se sentam à mesa redonda'))).toHaveLength(1);
    expect(table.some((e) => e.kind === 'VOTE')).toBe(true);
    expect((await getState(agent, id)).phaseSimulated).toBe(true);
    ok(await agent.post(`/api/seasons/${id}/simulate`).send({ untilEnd: true }));
    expect((await getState(agent, id)).season.status).toBe('FINISHED');
  });

  it('só existe no modo Jogador e enquanto ele está no jogo', async () => {
    const { agent } = await signUp('assiste');
    const auto = await createSeason(agent, 9, { mode: 'AUTOMATIC', plan: { dynamics: dynamicsWith({ RIVALRY: { chance: 100 } }) } });
    ok(await agent.post(`/api/seasons/${auto.id}/start`));
    expect((await agent.post(`/api/seasons/${auto.id}/rivalry`).send({ move: 'SILENCE' })).status).toBe(422);
    ok(await agent.post(`/api/seasons/${auto.id}/simulate`).send({ untilEnd: true }));
    const { days } = await historyOf(agent, auto.id);
    const tables = days.filter((d) => d.events.some((e) => e.kind === 'RIVALRY'));
    expect(tables.length).toBeGreaterThan(0);
    for (const day of tables) {
      const names = day.events.find((e) => e.kind === 'RIVALRY')!.playerIds;
      expect(day.roundTables[0].votes.every((v) => names.includes(v.targetId))).toBe(true);
    }

    // Com as frases desativadas, some o bate-boca e ficam os dois nomes: é neles que os votos caem.
    const kindsNow = async () => new Set((await historyOf(agent, auto.id)).days.flatMap((d) => d.events.map((e) => e.kind)));
    expect(await kindsNow()).toContain('CLASH');
    ok(await agent.patch(`/api/seasons/${auto.id}`).send({ showPhrases: false }));
    const quiet = await kindsNow();
    expect(quiet).not.toContain('CLASH');
    expect(quiet).toContain('RIVALRY');
  });
});
