import { describe, expect, it } from 'vitest';
import { pool } from '../../src/infrastructure/database/connection';
import { createSeason, dynamicsWith, ok, signUp } from '../helpers';
import { playAsHuman, State } from '../player-bot';

type Event = { phase: string; kind: string; text: string; playerIds: string[] };
type History = {
  players: { id: string; status: string }[];
  days: { day: { id: string; number: number }; events: Event[]; roundTables: unknown[]; missions: { name: string }[]; traitorsMeeting: { murder: { targetId: string } | null } | null }[];
};
type Special = State & { special: string | null; player: { role: string; mission: { preview: Event[]; prompt: string } | null } };
type Dinner = { day: number; victimId: string; saved?: boolean };

const PLAN = { missions: ['cemetery', 'bog', 'beacon'].map((key) => ({ missionId: `US_S2/${key}` })) };

describe('2ª temporada americana pela API', () => {
  it.each([
    ['Fiel, com os cômodos', false, true, 3],
    ['Traidor(a)', true, false, 11],
    ['Fiel, sem os cômodos', false, false, 29],
  ])('jantar, funeral e Círculo de Fogo jogando como %s', { timeout: 180_000 }, async (_, forceTraitor, rooms, seed) => {
    const { agent } = await signUp('taca');
    const dynamics = dynamicsWith({ ROOMS: rooms && { moves: 1, hints: true }, WITHDRAWALS: false }, 'US_S2');
    const newSeason = async (): Promise<string> => {
      const created = await createSeason(agent, 17, { mode: 'PLAYER', missionPool: 'US_S2', plan: { ...PLAN, dynamics }, human: { name: `Eu ${seed}` } });
      ok(await agent.post(`/api/seasons/${created.id}/start`));
      return created.id;
    };
    let id = '';
    const history = async () => ok<History>(await agent.get(`/api/seasons/${id}/history`));
    const memory = async () => (await pool.query<{ sim_state: { dinner?: Dinner } }>('SELECT sim_state FROM seasons WHERE id = $1', [id])).rows[0].sim_state;

    const seen = new Set<string>();
    let paused = 0;
    // O jogador pode sair do castelo antes do jantar (é sorteio): aí, outra temporada.
    for (let attempt = 0; attempt < 5 && paused === 0; attempt++) {
      id = await newSeason();
      seen.clear();
      await playAsHuman(agent, id, seed + attempt, {
        forceTraitor,
        onStep: async (step) => {
          const s = step as Special;
          if (!s.special || s.player.spectator) return;
          seen.add(s.special);
          expect(['TOWER', 'VOTE']).not.toContain(s.player.need);
          if (s.player.need !== 'MISSION') return;
          paused++;
          const secrets = s.player.mission!.preview.filter((e) => e.kind === 'SECRET');
          if (s.player.role !== 'TRAITOR') expect(secrets).toEqual([]);
          // Enquanto a cena espera a resposta, nada dela foi gravado.
          const today = (await history()).days.at(-1)!;
          expect(today.events.some((e) => e.phase === s.phase && e.kind === 'DINNER')).toBe(false);
        },
      });
    }
    expect(paused).toBeGreaterThan(0);

    const { days, players } = await history();
    const { dinner } = await memory();
    const dinnerDay = days.find((d) => d.events.some((e) => e.kind === 'DINNER'))!;
    expect(dinnerDay.day.number).toBe(dinner!.day);
    expect(dinnerDay.traitorsMeeting?.murder ?? null).toBeNull();
    const next = days.find((d) => d.day.number === dinner!.day + 1)!;
    expect(next.missions.map((m) => m.name)).toEqual(['O Funeral']);
    const dead = players.find((p) => p.id === dinner!.victimId)!;
    const buried = next.events.filter((e) => e.phase === 'MISSION' && e.kind === 'MURDER').map((e) => e.playerIds[0]);
    expect(buried).toEqual(dinner!.saved ? [] : [dead.id]);
    if (!dinner!.saved) expect(dead.status).toBe('MURDERED');

    if (seen.has('FIRE_CIRCLE')) {
      const circle = days.find((d) => d.events.some((e) => e.text.startsWith('Não há mesa redonda esta noite')))!;
      expect(circle.roundTables).toHaveLength(0);
    }
  });

  it('automática: todos os dias fecham, e o círculo substitui a mesa redonda', async () => {
    const { agent } = await signUp('autodois');
    const { id } = await createSeason(agent, 18, { mode: 'AUTOMATIC', missionPool: 'US_S2', plan: PLAN });
    ok(await agent.post(`/api/seasons/${id}/start`));
    expect(ok(await agent.post(`/api/seasons/${id}/simulate`).send({ untilEnd: true })).season.status).toBe('FINISHED');
    const { days } = ok<History>(await agent.get(`/api/seasons/${id}/history`));
    expect(days.flatMap((d) => d.missions).some((m) => m.name === 'O Funeral')).toBe(true);
    const circle = days.find((d) => d.events.some((e) => e.text.startsWith('Não há mesa redonda esta noite')))!;
    expect(circle.roundTables).toHaveLength(0);
  });
});
