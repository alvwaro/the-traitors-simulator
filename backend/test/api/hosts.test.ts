import { describe, expect, it } from 'vitest';
import { Agent, createSeason, dynamicsWith, ok, signUp } from '../helpers';
import { decisionFor, getState, picker, playAsHuman } from '../player-bot';

type Event = { phase: string; kind: string; text: string; playerIds: string[]; isPrivate: boolean };
type History = { days: { day: { number: number }; events: Event[] }[]; players: { id: string; role: string; isHuman: boolean }[] };

const createHost = async (agent: Agent, name = 'Lorde do Castelo', persona = 'THEATRICAL', extra: object = {}) =>
  ok(await agent.post('/api/hosts').send({ name, persona, ...extra }), 201);
const historyOf = async (agent: Agent, id: string) => ok<History>(await agent.get(`/api/seasons/${id}/history`));
const hostLines = (events: readonly Event[]) => events.filter((e) => e.kind === 'HOST');

/** Os acontecimentos de um dia, separados pelos momentos (o que veio antes do primeiro título fica sem nome). */
function byMoment(events: readonly Event[], phase: string): { title: string | null; events: Event[] }[] {
  const parts: { title: string | null; events: Event[] }[] = [{ title: null, events: [] }];
  for (const e of events.filter((x) => x.phase === phase)) {
    if (e.kind === 'MOMENT') parts.push({ title: e.text, events: [] });
    else parts.at(-1)!.events.push(e);
  }
  return parts;
}

/** Joga o primeiro dia inteiro, como na tela. Devolve o papel que saiu na mesa redonda (de noite, o jogador ainda pode ser recrutado). */
async function playFirstDay(agent: Agent, id: string): Promise<string> {
  const pick = picker(7);
  let drawn = '';
  for (let step = 0; step < 80; step++) {
    const s = await getState(agent, id);
    if (s.day > 1) return drawn;
    const me = s.player!;
    if (s.phase === 'TRAITOR_SELECTION' && s.phaseSimulated) drawn = s.activePlayers.find((p) => p.id === me.playerId)!.role;
    if (me.need) ok(await agent.post(`/api/seasons/${id}/simulate`).send({ decision: decisionFor(s, me, pick) }));
    else if (me.moment?.next) ok(await agent.post(`/api/seasons/${id}/moment`));
    else ok(await agent.post(`/api/seasons/${id}/${s.phaseSimulated ? 'advance' : 'simulate'}`).send({}));
  }
  throw new Error('o dia não chegou');
}

describe('biblioteca de apresentadores', () => {
  it('cria, lista em ordem, edita e apaga; o nome não se repete', async () => {
    const { agent } = await signUp('palco');
    const zelda = await createHost(agent, '  Zelda  ', 'DEADPAN', { imageUrl: 'https://example.com/z.png' });
    expect(zelda).toMatchObject({ name: 'Zelda', persona: 'DEADPAN', imageUrl: 'https://example.com/z.png' });
    const arno = await createHost(agent, 'Arno');
    expect(arno.imageUrl).toBeNull();
    expect(ok<{ name: string }[]>(await agent.get('/api/hosts')).map((h) => h.name)).toEqual(['Arno', 'Zelda']);

    expect((await agent.post('/api/hosts').send({ name: 'zelda', persona: 'DEADPAN' })).status).toBe(409);
    expect((await agent.post('/api/hosts').send({ name: 'Sem jeito', persona: 'CHATO' })).status).toBe(400);
    expect((await agent.post('/api/hosts').send({ name: ' ', persona: 'DEADPAN' })).status).toBe(400);
    expect((await agent.post('/api/hosts').send({ name: 'Foto', persona: 'DEADPAN', imageUrl: 'javascript:alert(1)' })).status).toBe(400);

    expect(ok(await agent.patch(`/api/hosts/${zelda.id}`).send({ persona: 'THEATRICAL', imageUrl: null }))).toMatchObject({ name: 'Zelda', persona: 'THEATRICAL', imageUrl: null });
    expect((await agent.patch(`/api/hosts/${zelda.id}`).send({ name: 'Arno' })).status).toBe(409);
    ok(await agent.delete(`/api/hosts/${zelda.id}`), 204);
    expect((await agent.delete(`/api/hosts/${zelda.id}`)).status).toBe(404);
  });

  it('é de quem criou: ninguém mais vê, edita ou usa', async () => {
    const { agent } = await signUp('dono');
    const host = await createHost(agent);
    const { agent: other } = await signUp('intruso');
    expect(ok(await other.get('/api/hosts'))).toEqual([]);
    expect((await other.patch(`/api/hosts/${host.id}`).send({ name: 'Meu' })).status).toBe(404);
    expect((await other.delete(`/api/hosts/${host.id}`)).status).toBe(404);
    expect((await other.post('/api/seasons').send({ name: 'Roubo', hostId: host.id })).status).toBe(404);
    const season = await createSeason(other, 3);
    expect((await other.patch(`/api/seasons/${season.id}`).send({ hostId: host.id })).status).toBe(404);
    // O mesmo nome na biblioteca de outra pessoa não atrapalha.
    await createHost(other);
  });
});

describe('quem apresenta a temporada', () => {
  it('entra, muda e sai a qualquer momento; a ficha editada vale na temporada, e a apagada continua nela', async () => {
    const { agent } = await signUp('vinculo');
    const host = await createHost(agent);
    const plain = await createSeason(agent, 4);
    expect(plain).toMatchObject({ host: null, humanRole: 'RANDOM' });

    const season = await createSeason(agent, 4, { hostId: host.id });
    const linked = { id: host.id, name: host.name, imageUrl: null, persona: 'THEATRICAL' };
    expect(season.host).toEqual(linked);
    ok(await agent.post(`/api/seasons/${season.id}/start`));

    // Mudar outra coisa não mexe em quem apresenta.
    expect(ok(await agent.patch(`/api/seasons/${season.id}`).send({ name: 'Outra' })).host).toEqual(linked);
    ok(await agent.patch(`/api/hosts/${host.id}`).send({ name: 'Milady', persona: 'DEADPAN', imageUrl: 'https://example.com/m.png' }));
    const edited = { id: host.id, name: 'Milady', imageUrl: 'https://example.com/m.png', persona: 'DEADPAN' };
    expect(ok(await agent.get(`/api/seasons/${season.id}`)).host).toEqual(edited);
    expect(ok(await agent.get(`/api/seasons/${plain.id}`)).host).toBeNull();

    ok(await agent.delete(`/api/hosts/${host.id}`), 204);
    expect(ok(await agent.get(`/api/seasons/${season.id}/state`)).season.host).toEqual(edited);
    expect(ok(await agent.patch(`/api/seasons/${season.id}`).send({ hostId: null })).host).toBeNull();
    expect((await agent.patch(`/api/seasons/${season.id}`).send({ hostId: host.id })).status).toBe(404);
  });

  it('automática: cenas inteiras no primeiro dia e, depois, uma fala por momento', async () => {
    const { agent } = await signUp('cena');
    const host = await createHost(agent);
    const plan = { dynamics: dynamicsWith({ WITHDRAWALS: false }, 'US_S2') };
    const season = await createSeason(agent, 14, { mode: 'AUTOMATIC', missionPool: 'US_S2', plan, hostId: host.id, maxPrizePot: 250000 });
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({ untilEnd: true }));
    const { days } = await historyOf(agent, season.id);

    const [first, ...others] = days;
    const arrival = byMoment(first.events, 'ARRIVAL').find((m) => m.title === 'Chegada')!;
    expect(hostLines(arrival.events).length).toBeGreaterThan(10);
    expect(hostLines(arrival.events).some((e) => e.text.includes('250.000'))).toBe(true);
    expect(hostLines(first.events.filter((e) => e.phase === 'TRAITOR_SELECTION')).length).toBeGreaterThan(10);
    // O primeiro conclave é uma cena curta, só para os Traidores.
    const conclave = hostLines(byMoment(first.events, 'TRAITORS_MEETING').find((m) => m.title === 'Conclave dos Traidores')!.events);
    expect(conclave).toHaveLength(3);
    const tapped = first.events.filter((e) => e.text.startsWith('Um toque no ombro')).map((e) => e.playerIds[0]);
    for (const line of conclave) expect(line).toMatchObject({ isPrivate: true, playerIds: expect.arrayContaining(tapped) });
    expect(conclave[0].playerIds).toHaveLength(tapped.length);

    for (const { day, events } of others) {
      expect([day.number, hostLines(events.filter((e) => e.phase === 'BREAKFAST')).length]).toEqual([day.number, 1]);
      for (const { title, events: told } of [...byMoment(events, 'MISSION'), ...byMoment(events, 'ROUND_TABLE'), ...byMoment(events, 'TRAITORS_MEETING')]) {
        const spoken = hostLines(told);
        if (['Missão', 'Mesa Redonda', 'Círculo de Fogo', 'O Jantar'].includes(title ?? '')) {
          expect([title, spoken.length]).toEqual([title, 1]);
          // Abre o momento: só quem acabou de chegar ao castelo fala antes.
          expect(told.filter((e) => e.kind !== 'ENTRANCE')[0]).toEqual(spoken[0]);
        } else expect(spoken).toEqual([]);
      }
    }
    const last = others.at(-1)!.events.filter((e) => e.phase === 'ENDGAME_ROUND_TABLE');
    expect(last.at(-1)!.kind).toBe('HOST');
  });

  it('modo Jogador, Fiel: sente os passos pararem atrás da cadeira e não sabe do encontro na torre', async () => {
    const { agent } = await signUp('fiel');
    const host = await createHost(agent, 'Seca', 'DEADPAN');
    const season = await createSeason(agent, 9, { mode: 'PLAYER', human: { name: 'Eu' }, humanRole: 'FAITHFUL', interactionLimit: 0, hostId: host.id });
    expect(season.humanRole).toBe('FAITHFUL');
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    expect(await playFirstDay(agent, season.id)).toBe('FAITHFUL');
    const { days, players } = await historyOf(agent, season.id);
    const me = players.find((p) => p.isHuman)!;
    const table = days[0].events.filter((e) => e.phase === 'TRAITOR_SELECTION');
    expect(table.filter((e) => e.isPrivate).map((e) => e.playerIds)).toEqual([[me.id], [me.id], [me.id]]);
    expect(table.some((e) => e.kind === 'SECRET')).toBe(false);
    expect(hostLines(days[0].events.filter((e) => e.phase === 'TRAITORS_MEETING'))).toEqual([]);
  });

  it('modo Jogador, Traidor(a): só o próprio ombro na mesa, e quem apresenta espera na torre', async () => {
    const { agent } = await signUp('traidor');
    const host = await createHost(agent);
    const season = await createSeason(agent, 13, { mode: 'PLAYER', human: { name: 'Eu' }, humanRole: 'TRAITOR', interactionLimit: 0, hostId: host.id });
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    expect((await agent.patch(`/api/seasons/${season.id}`).send({ humanRole: 'FAITHFUL' })).status).toBe(422);
    expect(await playFirstDay(agent, season.id)).toBe('TRAITOR');
    const { days, players } = await historyOf(agent, season.id);
    const me = players.find((p) => p.isHuman)!;
    const table = days[0].events.filter((e) => e.phase === 'TRAITOR_SELECTION');
    const taps = table.filter((e) => e.text.startsWith('Um toque no ombro'));
    expect(taps.map((e) => e.playerIds)).toEqual([[me.id]]);
    expect(table.at(-1)!.text).toContain('se reconhecem sob os capuzes');
    expect(hostLines(days[0].events.filter((e) => e.phase === 'TRAITORS_MEETING'))).toHaveLength(3);
  });

  it('modo Jogador até o fim: a fala que abre a mesa não conta como a mesa já feita', async () => {
    const { agent } = await signUp('atefim');
    const host = await createHost(agent);
    let opened = 0;
    // O jogador pode morrer antes da primeira mesa (é sorteio): aí, outra temporada.
    for (let attempt = 0; attempt < 6 && !opened; attempt++) {
      const season = await createSeason(agent, 9, { mode: 'PLAYER', human: { name: 'Eu' }, interactionLimit: 1, drama: true, hostId: host.id });
      ok(await agent.post(`/api/seasons/${season.id}/start`));
      await playAsHuman(agent, season.id, 5 + attempt, {
        onStep: async (s) => {
          if (s.player?.need !== 'VOTE' || s.phase !== 'ROUND_TABLE') return;
          const today = (await historyOf(agent, season.id)).days.at(-1)!;
          const table = byMoment(today.events, 'ROUND_TABLE').find((m) => m.title === 'Mesa Redonda')!;
          expect(hostLines(table.events)).toHaveLength(1);
          expect(s.phaseSimulated).toBe(false);
          opened++;
        },
      });
    }
    expect(opened).toBeGreaterThan(0);
  });

  it('recusa papéis que não existem', async () => {
    const { agent } = await signUp('papel');
    expect((await agent.post('/api/seasons').send({ name: 'X', humanRole: 'ASSASSINO' })).status).toBe(400);
  });
});

describe('temporada publicada com apresentador(a)', () => {
  it('quem copia recebe a temporada com quem apresentava, já na própria biblioteca', async () => {
    const { agent: author } = await signUp('autoria');
    const host = await createHost(author, 'Anfitriã', 'DEADPAN', { imageUrl: 'https://example.com/a.png' });
    const season = await createSeason(author, 4, { hostId: host.id });
    const pub = ok(await author.post('/api/publications').send({ kind: 'SEASON', sourceId: season.id }), 201);
    const profile = { name: 'Anfitriã', persona: 'DEADPAN', imageUrl: 'https://example.com/a.png' };
    expect(pub.season.host).toEqual(profile);

    const { agent: fan } = await signUp('copia');
    const copy = ok(await fan.post(`/api/publications/${pub.id}/copy-season`).send({}), 201);
    expect(copy.host).toMatchObject(profile);
    expect(copy.host.id).not.toBe(host.id);
    // Copiar de novo usa a mesma ficha da biblioteca, com o que a pessoa mudou nela.
    ok(await fan.patch(`/api/hosts/${copy.host.id}`).send({ persona: 'THEATRICAL' }));
    expect(ok(await fan.post(`/api/publications/${pub.id}/copy-season`).send({ name: 'De novo' }), 201).host).toEqual({ ...profile, id: copy.host.id, persona: 'THEATRICAL' });
    expect(ok<unknown[]>(await fan.get('/api/hosts'))).toHaveLength(1);

    const silent = await createSeason(author, 4);
    const other = ok(await author.post('/api/publications').send({ kind: 'SEASON', sourceId: silent.id }), 201);
    expect(other.season.host).toBeNull();
    expect(ok(await fan.post(`/api/publications/${other.id}/copy-season`).send({}), 201).host).toBeNull();
  });
});
