import { planFrom, type SeasonPlan } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { createSeason, dynamicsWith, ok, signUp } from '../helpers';

interface GuideMission {
  id: string;
  name: string;
  kind: 'REGULAR' | 'SEER' | 'FINALE';
  effects: string[];
}

describe('roteiro da temporada: missões e dinâmicas', () => {
  it('o guia é também o catálogo: cada missão com o id e o que pode deixar para a noite', async () => {
    const { agent } = await signUp('catalogo');
    const editions = ok<{ editions: { pool: string; missions: GuideMission[]; twists: { name: string }[] }[] }>(await agent.get('/api/editions')).editions;
    const of = (pool: string) => editions.find((e) => e.pool === pool)!;
    expect(of('US_S3').missions.find((m) => m.id === 'US_S3/longboat')).toMatchObject({ kind: 'REGULAR', effects: ['SHIELDS', 'TARGETS'] });
    expect(of('UK_S3').missions.filter((m) => m.kind !== 'REGULAR').map((m) => m.id)).toEqual(['UK_S3/seer', 'UK_S3/helicopter']);
    // Só a 3ª temporada (e as misturadas) teve o Vidente; os caixões, só a americana.
    expect(editions.filter((e) => e.missions.some((m) => m.kind === 'SEER')).map((e) => e.pool)).toEqual(['US_S3', 'UK_S3', 'MIX']);
    expect(editions.filter((e) => e.twists.some((t) => t.name === 'A Noite dos Caixões')).map((e) => e.pool)).toEqual(['US_S3', 'MIX']);
  });

  it('nasce da temporada do programa e muda item por item, só antes do início', async () => {
    const { agent } = await signUp('roteiro');
    const season = await createSeason(agent, 6, { mode: 'AUTOMATIC', missionPool: 'UK_S3' });
    expect(season.plan).toEqual(planFrom('UK_S3'));
    const patch = (body: object) => agent.patch(`/api/seasons/${season.id}`).send(body);
    const missions = [{ missionId: 'US_S4/fountain', shields: 'EXPOSED' }, { missionId: 'UK_S3/train', shields: 'SEASON' }];

    expect(ok(await patch({ plan: { missions: [missions[0], { missionId: 'UK_S3/train' }] } })).plan).toEqual({ ...planFrom('UK_S3'), missions });
    expect(ok(await patch({ plan: { dynamics: dynamicsWith({ SEER: false, HIDDEN_SHIELDS: { chance: 20 } }, 'UK_S3') } })).plan.missions).toEqual(missions);
    ok(await patch({ plan: { shuffled: true, finaleId: 'UK_S1/loch-glass' } }));
    const saved: SeasonPlan = ok(await agent.get(`/api/seasons/${season.id}`)).plan;
    expect(saved).toEqual({ missions, shuffled: true, finaleId: 'UK_S1/loch-glass', dynamics: dynamicsWith({ SEER: false, HIDDEN_SHIELDS: { chance: 20 } }, 'UK_S3') });

    // O que não existe é recusado com o motivo, e nada muda.
    expect(await patch({ plan: { missions: [{ missionId: 'UK_S3/nada' }] } })).toMatchObject({ status: 422, body: { message: 'Missão desconhecida: UK_S3/nada' } });
    expect((await patch({ plan: { missions: [{ missionId: 'UK_S3/train', shields: 'TALVEZ' }] } })).status).toBe(400);
    expect((await patch({ plan: { dynamics: { DRAGOES: {} } } })).status).toBe(400);
    expect((await patch({ plan: { dynamics: { HIDDEN_SHIELDS: { chance: 'muita' } } } })).status).toBe(400);
    expect(await patch({ plan: { dynamics: { HIDDEN_SHIELDS: { chance: 0 } } } })).toMatchObject({ status: 422, body: { message: 'Escudo Misterioso: chance em cada missão vai de 5 a 100%' } });

    // Trocar de base: as missões passam a ser as da nova; o escudo misterioso, posto à mão, continua.
    expect(ok(await patch({ missionPool: 'US_S1' })).plan).toEqual({ ...planFrom('US_S1'), dynamics: dynamicsWith({ HIDDEN_SHIELDS: { chance: 20 } }, 'US_S1') });
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    expect((await patch({ plan: { missions } })).status).toBe(422);
  });

  it('a simulação segue o roteiro: a ordem, os escudos de cada missão, a final e as missões das dinâmicas sem tomar o lugar de ninguém', async () => {
    const { agent } = await signUp('segue');
    const missions = [
      { missionId: 'US_S4/effigies', shields: 'SECRET' },
      { missionId: 'US_S1/wicker-men', shields: 'SEASON' },
      { missionId: 'US_S3/statues', shields: 'EXPOSED' },
      { missionId: 'US_S2/beacon', shields: 'SECRET' },
    ];
    const names = ['Os Homens de Vime', 'As Estátuas'];
    // Todos os escudos em segredo pela regra da temporada: a missão exposta mostra que o ajuste dela vale mais.
    const dynamics = { PARDON: {}, SEER: {}, HIDDEN_SHIELDS: { chance: 100 } };
    // O primeiro dia não tem missão: com 22 no castelo, a temporada dura o bastante para todas as do roteiro.
    const season = await createSeason(agent, 22, { mode: 'AUTOMATIC', missionPool: 'US_S1', plan: { missions, finaleId: 'US_S4/leap-of-faith', dynamics } });
    ok(await agent.post(`/api/seasons/${season.id}/start`));
    ok(await agent.post(`/api/seasons/${season.id}/simulate`).send({ untilEnd: true }));
    type Mission = { name: string; shieldsHidden?: boolean; rewards?: { playerId: string }[] };
    const played: Mission[] = ok(await agent.get(`/api/seasons/${season.id}/history`)).days.flatMap((d: { missions: Mission[] }) => d.missions);

    const guide = ok<{ editions: { missions: GuideMission[] }[] }>(await agent.get('/api/editions')).editions.flatMap((e) => e.missions);
    const nameOf = (id: string) => guide.find((m) => m.id === id)!.name;
    const special = ['O Campo dos Espantalhos', nameOf('US_S3/seer'), nameOf('US_S4/leap-of-faith')];
    const regular = played.filter((m) => !special.includes(m.name)).map((m) => m.name);
    // As do roteiro, na ordem e sem pular nenhuma; depois da última, recomeçam como revanche.
    const expected = missions.map((m) => nameOf(m.missionId));
    expect(expected).toEqual(expect.arrayContaining(names));
    expect(regular.length).toBeGreaterThanOrEqual(missions.length);
    expect(regular).toEqual(regular.map((_, i) => expected[i % 4] + ['', ' (revanche)', ' (revanche 2)', ' (revanche 3)'][Math.floor(i / 4)]));
    expect(played.at(-1)?.name).toBe(nameOf('US_S4/leap-of-faith'));
    // Entraram por fora, uma vez cada no máximo.
    expect(played.filter((m) => m.name === special[0]).length).toBeLessThanOrEqual(1);

    for (const mission of played.filter((m) => m.name.startsWith('As Estátuas'))) expect(mission.shieldsHidden ?? false).toBe(false);
    const secret = played.filter((m) => m.name.startsWith(nameOf('US_S4/effigies')) || m.name.startsWith(nameOf('US_S2/beacon')));
    expect(secret.some((m) => m.shieldsHidden)).toBe(true);
  });
});
