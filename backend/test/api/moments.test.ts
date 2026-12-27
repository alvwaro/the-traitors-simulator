import { describe, expect, it } from 'vitest';
import { createCharacters, createSeason, dynamicsWith, ok, signUp } from '../helpers';
import { decisionFor, getState, picker, playAsHuman } from '../player-bot';

/** As estações do dia como a tela mostra: cada passo é simular, seguir ou avançar. */
async function watch(agent: Awaited<ReturnType<typeof signUp>>['agent'], id: string, onStep: (s: any) => void) {
  for (let step = 0; step < 400; step++) {
    const s = ok<any>(await agent.get(`/api/seasons/${id}/state`));
    if (s.season.status === 'FINISHED') return;
    onStep(s);
    if (!s.phaseSimulated) ok(await agent.post(`/api/seasons/${id}/simulate`).send({}));
    else if (s.moment.next) {
      expect((await agent.post(`/api/seasons/${id}/advance`)).status).toBe(422);
      expect((await agent.post(`/api/seasons/${id}/simulate`).send({})).status).toBe(422);
      ok(await agent.post(`/api/seasons/${id}/moment`));
    } else ok(await agent.post(`/api/seasons/${id}/advance`));
  }
  throw new Error('a temporada não terminou');
}

describe('os momentos do dia em todas as temporadas simuladas', () => {
  it('automática: cada momento é uma tela, na mesma ordem do modo Jogador', async () => {
    const { agent } = await signUp('momentos');
    const season = await createSeason(agent, 9, { mode: 'AUTOMATIC', missionPool: 'US_S2' });
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    const days = new Map<number, string[]>();
    await watch(agent, season.id, (s) => {
      const seen = days.get(s.day) ?? [];
      if (seen.at(-1) !== s.moment.key) seen.push(s.moment.key);
      days.set(s.day, seen);
      expect(s.moment.steps.map((x: { key: string }) => x.key)).toContain(s.moment.key);
    });
    expect(days.get(1)).toEqual(['ARRIVAL', 'ARRIVAL_MORNING', 'SELECTION', 'EVENING', 'NIGHT']);
    expect(days.get(2)).toEqual(['BREAKFAST', 'MORNING', 'MISSION', 'AFTERNOON', 'TABLE', 'EVENING', 'NIGHT']);
    expect([...days.values()].at(-1)).toEqual(['BREAKFAST', 'MORNING', 'MISSION', 'FINAL']);

    const { days: history } = ok<any>(await agent.get(`/api/seasons/${season.id}/history`));
    const titles = history[1].events.filter((e: { kind: string }) => e.kind === 'MOMENT').map((e: { text: string }) => e.text);
    expect(titles).toEqual(['Manhã no Castelo', 'Missão', 'Tarde no Castelo', 'Mesa Redonda', 'Noite no Castelo', 'Torre dos Traidores']);
    // Aliança, só depois da escolha dos Traidores.
    expect(history[0].events.filter((e: { kind: string; phase: string }) => e.kind === 'ALLIANCE' && ['ARRIVAL', 'TRAITOR_SELECTION'].includes(e.phase))).toEqual([]);
  });

  it('Jogador sem os cômodos: os mesmos momentos, falando com o castelo inteiro; na chegada não há aliança', async () => {
    const { agent } = await signUp('semcomodos');
    const season = await createSeason(agent, 9, { mode: 'PLAYER', human: { name: 'Eu' }, interactionLimit: 1 });
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    const keys = new Set<string>();
    await playAsHuman(agent, season.id, 11, {
      onStep: async (s) => {
        const me = s.player;
        if (!me?.moment || !me.isActive) return;
        keys.add(me.moment.key);
        expect(me.rooms).toBeNull();
        if (s.phase === 'ARRIVAL') {
          expect(me.invites).toEqual([]);
          expect(me.allowedActions).not.toContain('ALLIANCE');
        }
      },
    });
    for (const key of ['ARRIVAL_MORNING', 'SELECTION', 'EVENING']) expect(keys).toContain(key);
  });
});

describe('Convidado Surpresa', () => {
  it('alguém do banco entra no começo de uma mesa redonda e já vota', async () => {
    const { agent } = await signUp('convidado');
    const reserveIds = await createCharacters(agent, ['Reserva A', 'Reserva B', 'Reserva C']);
    const dynamics = dynamicsWith({ LATE_ARRIVAL: { arrivals: 2 }, WITHDRAWALS: false }, 'US_S2');
    const season = await createSeason(agent, 16, { mode: 'AUTOMATIC', missionPool: 'US_S2', plan: { dynamics }, reserveIds });
    expect(season.reserveIds).toEqual(reserveIds);
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    expect((await agent.patch(`/api/seasons/${season.id}`).send({ reserveIds: [] })).status).toBe(422);
    ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({ untilEnd: true }));

    const { days, players } = ok<any>(await agent.get(`/api/seasons/${season.id}/history`));
    const guests = players.filter((p: { characterId: string }) => reserveIds.includes(p.characterId));
    expect(guests).toHaveLength(2);
    for (const guest of guests) {
      const day = days.find((d: any) => d.events.some((e: any) => e.kind === 'ENTRANCE' && e.playerIds[0] === guest.id && e.text.includes('as portas do salão se abrem')));
      expect(day.day.number).toBeGreaterThanOrEqual(3);
      expect(day.roundTables[0].votes.some((v: { voterId: string }) => v.voterId === guest.id)).toBe(true);
    }
  });

  it('modo Jogador: a pessoa nova já está à mesa na hora de votar; com o banco vazio, ninguém entra', async () => {
    const { agent } = await signUp('convidadoj');
    const reserveIds = await createCharacters(agent, ['Surpresa']);
    const pick = picker(3);
    let seen = false;
    for (let seed = 1; seed <= 6 && !seen; seed++) {
      const season = await createSeason(agent, 12, { mode: 'PLAYER', missionPool: 'US_S2', human: { name: 'Eu' }, interactionLimit: 0, reserveIds });
      ok(await agent.post(`/api/seasons/${season.id}/start`));
      await playAsHuman(agent, season.id, seed, {
        onStep: async (s) => {
          const guest = s.activePlayers.find((p) => p.name === 'Surpresa');
          if (seen || !guest || s.player?.need !== 'VOTE') return;
          expect(s.player.moment?.key).toBe('TABLE');
          expect(decisionFor(s, s.player, pick).voteTargetId).toBeTruthy();
          ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({ decision: { voteTargetId: guest.id } }));
          seen = true;
        },
      });
    }
    expect(seen).toBe(true);

    const empty = await createSeason(agent, 12, { mode: 'AUTOMATIC', missionPool: 'US_S2' });
    ok(await agent.post(`/api/seasons/${empty.id}/start`));
    ok(await agent.post(`/api/seasons/${empty.id}/simulate`).send({ untilEnd: true }));
    expect(ok<any>(await agent.get(`/api/seasons/${empty.id}/history`)).players).toHaveLength(12);
  });

  it('o banco só aceita personagens da própria biblioteca', async () => {
    const [mine, other] = [await signUp('dono'), await signUp('alheio')];
    const reserveIds = await createCharacters(other.agent, ['De Outra Pessoa']);
    const season = await createSeason(mine.agent, 5, { mode: 'AUTOMATIC' });
    expect((await mine.agent.patch(`/api/seasons/${season.id}`).send({ reserveIds })).status).toBeGreaterThanOrEqual(400);
  });
});

describe('a final com dois', () => {
  it('ninguém escolhe entre encerrar e banir: o jogo acaba sozinho', async () => {
    const { agent } = await signUp('dois');
    let endedWithTwo = 0;
    for (let seed = 1; seed <= 8 && !endedWithTwo; seed++) {
      const season = await createSeason(agent, 5, { mode: 'PLAYER', human: { name: 'Eu' }, interactionLimit: 0 });
      ok(await agent.post(`/api/seasons/${season.id}/start`));
      // Sempre banir de novo: a final só para quando restam dois.
      for (let step = 0; step < 200; step++) {
        const s = await getState(agent, season.id);
        if (s.season.status === 'FINISHED') break;
        const me = s.player!;
        if (s.activePlayers.length <= 2) {
          expect(me.need).toBeNull();
          endedWithTwo++;
        }
        const next = async (path: string, body: object = {}) => ok(await agent.post(`/api/seasons/${season.id}/${path}`).send(body));
        if (!me.isActive) await next('simulate', { untilEnd: true });
        else if (me.need || me.pendingOffer) await next('simulate', { decision: me.need === 'FINAL_TABLE' ? { endgameChoice: 'BANISH_AGAIN' } : decisionFor(s, me, picker(seed * 100 + step)) });
        else if (me.moment?.next) await next('moment');
        else await next(s.phaseSimulated ? 'advance' : 'simulate');
      }
      const { days } = ok<any>(await agent.get(`/api/seasons/${season.id}/history`));
      if (endedWithTwo) expect(days.at(-1).events.some((e: { text: string }) => e.text.startsWith('Fim do jogo.'))).toBe(true);
    }
    expect(endedWithTwo).toBeGreaterThan(0);
  });
});
