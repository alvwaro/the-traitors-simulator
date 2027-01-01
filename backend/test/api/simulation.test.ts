import { describe, expect, it } from 'vitest';
import { MISSION_POOLS, type MissionPool } from '@traitors/shared';
import { createSeason, dynamicsWith, ok, signUp } from '../helpers';
import { playAsHuman } from '../player-bot';
import { pool } from '../../src/infrastructure/database/connection';

describe('simulação automática e modo Jogador', () => {
  it.each([...MISSION_POOLS.entries()])('simula uma temporada automática inteira (%i: %s)', async (i, missionPool) => {
    const { agent } = await signUp('auto');
    const plan = i % 2 ? { dynamics: dynamicsWith({ WITHDRAWALS: false }, missionPool) } : undefined;
    const season = await createSeason(agent, 12 + (i % 3) * 2, { mode: 'AUTOMATIC', chaos: (i * 15) % 100, missionPool, plan, maxPrizePot: 60000 });
    ok(await agent.patch(`/api/seasons/${season.id}`).send({ chaos: 40, missionPool }));
    ok(await agent.post(`/api/seasons/${season.id}/relationships/regenerate`));
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    expect((await agent.post(`/api/seasons/${season.id}/relationships/regenerate`)).status).toBe(422);

    // Primeiro uma fase por vez, com o termômetro do castelo.
    ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({}));
    const relationships = ok(await agent.get(`/api/seasons/${season.id}/relationships`));
    expect(relationships.standings.length).toBeGreaterThan(0);
    const { fromId, toId } = relationships.relationships[0];
    ok(await agent.patch(`/api/seasons/${season.id}/relationships`).send({ fromId, toId, trust: 10, liking: 5, hatred: 90, allied: false }));
    expect((await agent.post(`/api/seasons/${season.id}/simulate`).send({})).status).toBe(422);

    const end = ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({ untilEnd: true }));
    expect(end.season.status).toBe('FINISHED');
    expect(ok(await agent.get(`/api/seasons/${season.id}/history`)).days.length).toBeGreaterThan(2);
  });

  it('joga temporadas no modo Jogador respondendo a tudo o que a tela pede', async () => {
    const { agent } = await signUp('jogador');
    const needs = new Set<string>();
    let talked = 0;
    let moved = 0;
    const runs: [MissionPool, number, boolean, boolean][] = [
      ['US_S3', 16, true, false],
      ['US_S3', 14, false, true],
      ['UK_S2', 14, true, false],
      ['MIX', 12, false, true],
      ['UK_S3', 12, true, false],
    ];
    for (const [i, [missionPool, size, forceTraitor, rooms]] of runs.entries()) {
      const season = await createSeason(agent, size - 1, {
        mode: 'PLAYER',
        missionPool,
        chaos: 20 * i,
        interactionLimit: 3,
        plan: { dynamics: dynamicsWith({ ROOMS: rooms && { moves: 2, hints: i % 2 === 0 } }, missionPool) },
        human: { name: `Eu ${i}`, imageUrl: 'https://example.com/eu.png' },
      });
      ok(await agent.post(`/api/seasons/${season.id}/start`));
      expect((await agent.post(`/api/seasons/${season.id}/simulate`).send({ untilEnd: true })).status).toBe(422);
      const result = await playAsHuman(agent, season.id, 7 + i * 31, { forceTraitor });
      result.seenNeeds.forEach((n) => needs.add(n));
      talked += result.talked;
      moved += result.moved;
    }
    expect(talked).toBeGreaterThan(10);
    expect(moved).toBeGreaterThan(0);
    expect(needs.has('VOTE')).toBe(true);
    expect(needs.has('MISSION')).toBe(true);
    // Cinco temporadas inteiras, com uma chamada para cada pergunta das missões.
  }, 180_000);

  it('escudo pego em segredo: o jogador só vê o dele na missão; no fim do jogo, vê todos', async () => {
    const { agent } = await signUp('segredos');
    const plan = { missions: [{ missionId: 'US_S4/fountain' }], dynamics: {} };
    const { id } = await createSeason(agent, 11, { mode: 'PLAYER', plan, human: { name: 'Eu' } });
    ok(await agent.post(`/api/seasons/${id}/start`));
    type Mission = { id: string; name: string; shieldsHidden: boolean; rewards: { playerId: string }[] };
    const fountains = async (): Promise<Mission[]> =>
      ok(await agent.get(`/api/seasons/${id}/history`)).days.flatMap((d: { missions: Mission[] }) => d.missions).filter((m: Mission) => m.name.startsWith('A Fonte das Estátuas'));
    const holdersOf = async (mission: Mission) =>
      (await pool.query<{ player_id: string; hidden: boolean }>('SELECT player_id, hidden FROM mission_rewards WHERE mission_id = $1', [mission.id])).rows;

    let checked = 0;
    await playAsHuman(agent, id, 11, {
      onStep: async (s) => {
        const me = s.player!;
        if (s.phase !== 'MISSION' || !s.phaseSimulated || me.spectator) return;
        const [mission] = (await fountains()).slice(-1);
        const taken = await holdersOf(mission);
        expect(taken.every((r) => r.hidden)).toBe(true);
        // Se ninguém mais pegou neste sorteio, alguém pega agora.
        const other = s.activePlayers.find((p) => p.id !== me.playerId)!;
        await pool.query("INSERT INTO mission_rewards (mission_id, player_id, reward_type, hidden) VALUES ($1, $2, 'SHIELD', true) ON CONFLICT DO NOTHING", [mission.id, other.id]);

        const mine = taken.some((r) => r.player_id === me.playerId);
        const [seen] = (await fountains()).slice(-1);
        expect(seen.rewards.map((r) => r.playerId)).toEqual(mine ? [me.playerId] : []);
        expect(seen.shieldsHidden).toBe(!mine);
        checked++;
      },
    });
    expect(checked).toBeGreaterThan(0);

    for (const mission of await fountains()) {
      expect(mission.shieldsHidden).toBe(false);
      expect(mission.rewards.map((r) => r.playerId).sort()).toEqual((await holdersOf(mission)).map((r) => r.player_id).sort());
    }
  });

  it('drama e frases só mudam a tela: valem em qualquer momento, e sem frases sobra o que importa', async () => {
    const { agent } = await signUp('falas');
    type Event = { kind: string; playerIds: string[] };
    const events = async (seasonId: string): Promise<Event[]> => ok(await agent.get(`/api/seasons/${seasonId}/history`)).days.flatMap((d: { events: Event[] }) => d.events);
    const dialogues = async (seasonId: string) => (await events(seasonId)).filter((e) => e.kind === 'DIALOGUE');

    // Automática sem frases: a narrativa fica com eliminações, votos e missões.
    const auto = await createSeason(agent, 10, { mode: 'AUTOMATIC', showPhrases: false });
    expect(auto).toMatchObject({ drama: false, showPhrases: false });
    ok(await agent.post(`/api/seasons/${auto.id}/start`));
    ok(await agent.post(`/api/seasons/${auto.id}/simulate`).send({ untilEnd: true }));
    expect(await dialogues(auto.id)).toHaveLength(0);
    expect((await events(auto.id)).some((e) => e.kind === 'VOTE')).toBe(true);
    // As falas continuam guardadas: ligar de novo traz tudo de volta, mesmo com a temporada encerrada.
    expect(ok(await agent.patch(`/api/seasons/${auto.id}`).send({ showPhrases: true }))).toMatchObject({ status: 'FINISHED', showPhrases: true });
    expect((await dialogues(auto.id)).length).toBeGreaterThan(0);

    // Modo Jogador sem frases: só as que envolvem o jogador.
    const played = await createSeason(agent, 11, { mode: 'PLAYER', human: { name: 'Eu' }, drama: true, showPhrases: false });
    expect(played).toMatchObject({ drama: true, showPhrases: false });
    const humanId = played.players.find((p: { isHuman: boolean }) => p.isHuman).id;
    ok(await agent.post(`/api/seasons/${played.id}/start`));
    ok(await agent.post(`/api/seasons/${played.id}/simulate`).send({}));
    // No meio do jogo, drama e frases mudam; o resto das configurações, não.
    expect(ok(await agent.patch(`/api/seasons/${played.id}`).send({ drama: false }))).toMatchObject({ status: 'IN_PROGRESS', drama: false, showPhrases: false });
    expect((await agent.patch(`/api/seasons/${played.id}`).send({ chaos: 90 })).status).toBe(422);
    await playAsHuman(agent, played.id, 3);
    const mine = await dialogues(played.id);
    expect(mine.every((e) => e.playerIds.includes(humanId))).toBe(true);
    ok(await agent.patch(`/api/seasons/${played.id}`).send({ showPhrases: true }));
    const all = await dialogues(played.id);
    expect(all.length).toBeGreaterThan(mine.length);
    expect(all.some((e) => !e.playerIds.includes(humanId))).toBe(true);
  });

  it('cômodos do castelo: escolher aonde ir antes de conversar, só falar com quem está lá e trocar só enquanto houver trocas', async () => {
    const { agent } = await signUp('comodos');
    type Rooms = { open: { id: string; count: number | null; voiceId: string | null }[]; currentId: string | null; hereIds: string[]; movesLeft: number };
    const season = await createSeason(agent, 11, { mode: 'PLAYER', plan: { dynamics: dynamicsWith({ ROOMS: {} }) }, human: { name: 'Eu', imageUrl: null } });
    expect(season.plan.dynamics).toMatchObject({ ROOMS: { moves: 1, hints: true }, PARDON: {} });
    const tooMany = await agent.patch(`/api/seasons/${season.id}`).send({ plan: { dynamics: { ROOMS: { moves: 9 } } } });
    expect(tooMany).toMatchObject({ status: 422, body: { message: 'Cômodos do Castelo: trocas de cômodo por momento vai de 0 a 5' } });
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    expect((await agent.patch(`/api/seasons/${season.id}`).send({ plan: { dynamics: {} } })).status).toBe(422);

    // Primeiro a cena da chegada (sem conversa); os cômodos vêm na manhã no castelo.
    const before = ok(await agent.get(`/api/seasons/${season.id}/state`));
    expect(before.player.rooms).toBeNull();
    expect(before.player.canTalk).toBe(false);
    expect(before.player.moment).toMatchObject({ key: 'ARRIVAL', label: 'Chegada', next: null, continueLabel: 'Abrir os portões' });
    // O primeiro dia não tem missão: chegada, manhã, a escolha à mesa, tarde e o conclave.
    expect(before.player.moment.steps.map((step: { label: string }) => step.label)).toEqual([
      'Chegada',
      'Manhã no Castelo',
      'Mesa Redonda',
      'Tarde no Castelo',
      'Conclave dos Traidores',
    ]);
    const arrived = ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({}));
    expect(arrived.player).toMatchObject({ rooms: null, canTalk: false, moment: { label: 'Chegada', next: 'Explorar o castelo', following: 'Manhã no Castelo' } });
    const scene = ok(await agent.get(`/api/seasons/${season.id}/history`)).days[0].events.length;
    const state = ok(await agent.post(`/api/seasons/${season.id}/moment`));
    const me = state.player.playerId as string;
    let rooms: Rooms = state.player.rooms;
    // A manhã mostra só o que vem depois da cena.
    expect(state.player.moment).toMatchObject({ key: 'ARRIVAL_MORNING', label: 'Manhã no Castelo', next: null, following: 'Mesa Redonda' });
    expect(state.player.moment.since).toBeGreaterThanOrEqual(scene);
    expect(rooms.currentId).toBeNull();
    expect(rooms.movesLeft).toBe(1);
    // Com as dicas: quantos estão em cada cômodo (todos menos você) e uma voz reconhecida.
    expect(rooms.open.reduce((sum, r) => sum + (r.count ?? 0), 0)).toBe(11);
    expect(rooms.open.every((r) => r.voiceId)).toBe(true);
    const others = state.activePlayers.filter((p: { id: string }) => p.id !== me);
    const talk = (targetId: string) => agent.post(`/api/seasons/${season.id}/interactions`).send({ targetId, action: 'TRUST' });
    expect((await talk(others[0].id)).body.message).toBe('Escolha primeiro um cômodo do castelo');

    const [first, second] = rooms.open;
    rooms = ok(await agent.post(`/api/seasons/${season.id}/room`).send({ roomId: first.id })).player.rooms;
    expect(rooms).toMatchObject({ currentId: first.id, movesLeft: 1 });
    expect(rooms.hereIds).toHaveLength(first.count!);
    expect(rooms.hereIds).toContain(first.voiceId);
    const outside = others.find((p: { id: string }) => !rooms.hereIds.includes(p.id));
    expect((await talk(outside.id)).body.message).toBe('Essa pessoa não está no cômodo onde você está');
    ok(await talk(rooms.hereIds[0]));

    // A distribuição fica guardada: trocar de cômodo leva aonde a dica mostrou.
    rooms = ok(await agent.post(`/api/seasons/${season.id}/room`).send({ roomId: second.id })).player.rooms;
    expect(rooms).toMatchObject({ currentId: second.id, movesLeft: 0 });
    expect(rooms.hereIds).toHaveLength(second.count!);
    expect((await agent.post(`/api/seasons/${season.id}/room`).send({ roomId: first.id })).body.message).toBe('Você não pode mais trocar de cômodo neste momento');
    expect((await agent.post(`/api/seasons/${season.id}/room`).send({ roomId: 'TORRE' })).status).toBe(400);

    // Depois da manhã: a escolha dos traidores à mesa (sem conversa), a tarde no castelo (cômodos) e o conclave.
    const table = ok(await agent.post(`/api/seasons/${season.id}/advance`));
    expect(table).toMatchObject({ phase: 'TRAITOR_SELECTION', player: { canTalk: false, rooms: null, moment: { label: 'Mesa Redonda', following: 'Tarde no Castelo' } } });
    ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({}));
    const afternoon = ok(await agent.post(`/api/seasons/${season.id}/advance`));
    expect(afternoon.phase).toBe('TRAITORS_MEETING');
    expect(afternoon.player.moment).toMatchObject({ key: 'EVENING', label: 'Tarde no Castelo', following: 'Conclave dos Traidores' });
    expect(afternoon.player.rooms?.currentId).toBeNull();

    // Fiel num cômodo antes da noite: a fase é a da torre, mas a própria conversa (até a pública) aparece inteira.
    await pool.query("UPDATE players SET role = 'FAITHFUL', is_original_traitor = false WHERE id = $1", [me]);
    const inside: Rooms = ok(await agent.post(`/api/seasons/${season.id}/room`).send({ roomId: afternoon.player.rooms.open[0].id })).player.rooms;
    ok(await agent.post(`/api/seasons/${season.id}/interactions`).send({ targetId: inside.hereIds[0], action: 'ACCUSE' }));
    const { rows: saved } = await pool.query("SELECT id FROM simulation_events WHERE season_id = $1 AND phase = 'TRAITORS_MEETING' ORDER BY sequence", [season.id]);
    const shown = ok(await agent.get(`/api/seasons/${season.id}/history`)).days[0].events.filter((e: { phase: string }) => e.phase === 'TRAITORS_MEETING');
    expect(shown.map((e: { id: string }) => e.id)).toEqual(saved.map((r: { id: string }) => r.id));
    // A acusação é pública: a fala e a resposta não são conversa particular.
    expect(shown.filter((e: { kind: string; isPrivate?: boolean }) => !e.isPrivate).map((e: { kind: string }) => e.kind)).toEqual(expect.arrayContaining(['PLAYER', 'REACTION']));

    // Sem dicas: só os nomes dos cômodos.
    const blind = await createSeason(agent, 6, { mode: 'PLAYER', plan: { dynamics: { ROOMS: { hints: false } } }, human: { name: 'Eu de novo', imageUrl: null } });
    ok(await agent.post(`/api/seasons/${blind.id}/start`));
    ok(await agent.post(`/api/seasons/${blind.id}/simulate`).send({}));
    const blindRooms: Rooms = ok(await agent.post(`/api/seasons/${blind.id}/moment`)).player.rooms;
    expect(blindRooms.open.every((r) => r.count === null && r.voiceId === null)).toBe(true);
  });

  it('cômodos do castelo: só nos momentos livres do dia; a mesa e a torre vêm depois, quando o jogador segue', async () => {
    const { agent } = await signUp('momentos');
    const seen = new Set<string>();
    for (const [i, forceTraitor] of [false, true].entries()) {
      let tableChecked = false;
      // O jogador Fiel pode ser assassinado na primeira noite, antes de existir mesa: aí vale a próxima partida.
      for (let game = 0; game < 4 && !tableChecked; game++) {
        const season = await createSeason(agent, 13, { mode: 'PLAYER', plan: { dynamics: dynamicsWith({ ROOMS: { moves: 2 }, RIVALRY: false }) }, interactionLimit: 2, human: { name: `Eu ${i}`, imageUrl: null } });
        ok(await agent.post(`/api/seasons/${season.id}/start`));
        await playAsHuman(agent, season.id, 11 + i * 17 + game, {
          forceTraitor,
          onStep: async (s) => {
            const me = s.player;
            if (!me || me.spectator || !me.isActive) return;
            if (me.rooms) {
              seen.add(`${s.phase}:${s.phaseSimulated}`);
              // Nunca no café, na mesa redonda, na missão em si, na torre ou na mesa final.
              expect(['ARRIVAL:true', 'MISSION:false', 'ROUND_TABLE:false', 'TRAITORS_MEETING:false']).toContain(`${s.phase}:${s.phaseSimulated}`);
              expect(me.towerTalk).toBe(false);
            }
            if (s.phase === 'BREAKFAST' && s.phaseSimulated) expect(me.rooms).toBeNull();
            if (s.phase === 'ROUND_TABLE' && !s.phaseSimulated && me.moment?.next) {
              // Tarde no castelo (cômodos): ainda não é hora de votar.
              expect(me.need).toBeNull();
              expect(me.moment.label).toBe('Tarde no Castelo');
              if (!tableChecked) {
                tableChecked = true;
                expect((await agent.post(`/api/seasons/${season.id}/simulate`).send({})).body.message).toBe('Antes, escolha: ir para a mesa redonda');
                const atTable = ok(await agent.post(`/api/seasons/${season.id}/moment`)).player;
                // À mesa: todos juntos (sem cômodos), o voto e as conversas de novo.
                expect(atTable).toMatchObject({ rooms: null, need: 'VOTE', moment: { label: 'Mesa Redonda', next: null, following: 'Noite no Castelo' }, interactionsLeft: 2 });
              }
            }
          },
        });
      }
      expect(tableChecked).toBe(true);
    }
    expect([...seen].sort()).toEqual(['ARRIVAL:true', 'MISSION:false', 'ROUND_TABLE:false', 'TRAITORS_MEETING:false']);
  });

  it('o Poder do Perdão: a missão dos espantalhos sai uma vez e a mesa daquele dia termina em banimento ou perdão', async () => {
    const { agent } = await signUp('perdao');
    type Day = { number: number; missions: { name: string }[]; roundTables: { kind: string; banishedPlayerId: string | null; pardonedPlayerId: string | null; votes: unknown[] }[] };
    let found = 0;
    for (let i = 0; i < 4 && found < 2; i++) {
      const season = await createSeason(agent, 16, { mode: 'AUTOMATIC', plan: { dynamics: dynamicsWith({ WITHDRAWALS: false }) }, chaos: 30 });
      ok(await agent.post(`/api/seasons/${season.id}/start`));
      ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({ untilEnd: true }));
      const days: Day[] = ok(await agent.get(`/api/seasons/${season.id}/history`)).days;
      const withScarecrows = days.filter((d) => d.missions.some((m) => m.name === 'O Campo dos Espantalhos'));
      expect(withScarecrows.length).toBeLessThanOrEqual(1);
      if (!withScarecrows.length) continue;
      found++;
      const table = withScarecrows[0].roundTables.find((t) => t.kind === 'REGULAR')!;
      // Exatamente um: ou alguém foi banido, ou o mais votado foi perdoado.
      expect(!!table.banishedPlayerId).toBe(!table.pardonedPlayerId);
      expect(table.votes.length).toBeGreaterThan(0);
    }
    expect(found).toBeGreaterThan(0);

    // Sem o poder no roteiro, a missão dos espantalhos não sai.
    const off = await createSeason(agent, 16, { mode: 'AUTOMATIC', plan: { dynamics: dynamicsWith({ WITHDRAWALS: false, PARDON: false }) } });
    ok(await agent.post(`/api/seasons/${off.id}/start`));
    ok(await agent.post(`/api/seasons/${off.id}/simulate`).send({ untilEnd: true }));
    const days: Day[] = ok(await agent.get(`/api/seasons/${off.id}/history`)).days;
    expect(days.some((d) => d.missions.some((m) => m.name === 'O Campo dos Espantalhos'))).toBe(false);
  });
});
