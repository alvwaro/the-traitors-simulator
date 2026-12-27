import { describe, expect, it } from 'vitest';
import { viewerOf, visibleEvents, visibleMission } from '../../src/application/services/playerView';
import { Mission, Player, Season, SimulationEvent } from '../../src/domain/entities';
import { GamePhase, MissionEffect, PlayerRole, PlayerStatus, SeasonMode, SeasonStatus, ShieldReveal } from '../../src/domain/enums';
import { EDITIONS } from '../../src/domain/simulation/missions/catalog';
import { MissionDefinition } from '../../src/domain/simulation/missions/MissionContext';
import { fillMissingRelationships, RelationshipMatrix } from '../../src/domain/simulation/RelationshipMatrix';
import { seededRng } from '../../src/domain/simulation/random';
import { SimulationEngine } from '../../src/domain/simulation/SimulationEngine';
import { SimPlayer, traitsOf } from '../../src/domain/simulation/traits';

/** As missões em que quem fica com um escudo guarda segredo. */
const MISSIONS = EDITIONS.filter((e) => e.pool !== 'MIX')
  .flatMap((e) => e.missions)
  .filter((m) => m.effects.includes(MissionEffect.SECRET_SHIELDS));

const ME = 'p0';

/** O elenco: o jogador, três Traidores e doze Fiéis, todos desconfiados e pouco leais (os que mais pegam escudo). */
function cast(mine: PlayerRole): SimPlayer[] {
  const roles = [mine, ...Array<PlayerRole>(3).fill(PlayerRole.TRAITOR), ...Array<PlayerRole>(12).fill(PlayerRole.FAITHFUL)];
  return roles.map((role, i) => ({ id: `p${i}`, name: `P${i}`, role, behaviorIds: [], traits: traitsOf([{ paranoia: 45, loyalty: -40, deception: 30, skill: 40 }]) }));
}

interface Options {
  /** O papel do jogador (sem isto, a missão é jogada sem ele). */
  role?: PlayerRole;
  /** Achou o escudo: conta ao grupo ou (o normal) guarda segredo. */
  tells?: boolean;
  shields?: ShieldReveal;
}

/** Joga a missão do começo ao fim e devolve como ela fica gravada. */
function play(def: MissionDefinition, run: number, { role, tells = false, shields }: Options = {}) {
  const players = cast(role ?? PlayerRole.FAITHFUL);
  const answers: string[] = [];
  for (let step = 0; step < 10; step++) {
    const matrix = new RelationshipMatrix();
    fillMissingRelationships(matrix, players, seededRng(`m${run}`), 0);
    const engine = new SimulationEngine({ rng: seededRng(`${def.key}:${run}`), matrix, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: String, day: 3, dynamics: {}, humanId: role && ME });
    const out = engine.mission(def, answers, shields);
    if (out.pending) {
      // Varia entre as respostas possíveis: numas rodadas ele pega o escudo, noutras deixa lá.
      const options = out.pending.question.options.filter((o) => (o.id === 'tell') === tells);
      answers.push(options[run % options.length].id);
      continue;
    }
    const mission = Mission.create({ dayId: 'd', name: def.name, shieldsHidden: out.shieldsHidden });
    for (const id of out.shieldIds) mission.grantShield(id, out.secretShieldIds!.includes(id));
    const events = engine.events.map((e, sequence) => SimulationEvent.create({ ...e, seasonId: 's', dayId: 'd', phase: GamePhase.MISSION, sequence }).toJSON());
    return { mission: mission.toJSON(), events, holders: out.shieldIds, secret: out.secretShieldIds };
  }
  throw new Error(`"${def.name}" não terminou`);
}

/** Quem está olhando: o jogador (com este papel e situação) ou, sem jogador, quem assiste. */
function viewer({ mode = SeasonMode.PLAYER, role = PlayerRole.FAITHFUL, status = PlayerStatus.ACTIVE, finished = false }: { mode?: SeasonMode; role?: PlayerRole; status?: PlayerStatus; finished?: boolean } = {}) {
  const season = Season.create({ name: 'Castelo', ownerId: 'u', mode });
  const me = new Player({ ...Player.create({ seasonId: season.id, name: 'Eu', role, isHuman: true }).toJSON(), id: ME, status });
  return viewerOf(finished ? new Season({ ...season.toJSON(), status: SeasonStatus.FINISHED }) : season, [me]);
}

const aboutShields = (events: ReturnType<typeof play>['events']) => events.filter((e) => /escudo|protegid/i.test(e.text) && e.playerIds.length > 0);
const holdersIn = (mission: ReturnType<typeof visibleMission>) => mission.rewards.map((r) => r.playerId);

describe.each(MISSIONS.map((m) => [m.id, m] as const))('escudo guardado em segredo: %s', (_, def) => {
  it('só o público fica sabendo quem pegou', () => {
    let taken = 0;
    for (let run = 0; run < 40; run++) {
      const { mission, events, holders, secret } = play(def, run);
      expect(secret).toEqual(holders);
      // Cada um aparece numa única linha sobre escudo, e ela não é para o castelo.
      expect(aboutShields(events).map((e) => [e.kind, e.isPrivate, ...e.playerIds])).toEqual(holders.map((id) => ['SECRET', true, id]));
      taken += holders.length;

      const watching = visibleMission(mission, viewer({ mode: SeasonMode.AUTOMATIC }));
      expect(holdersIn(watching)).toEqual(holders);
      expect(watching.rewards.some((r) => r.hidden) || watching.shieldsHidden).toBe(false);
    }
    expect(taken).toBeGreaterThan(0);
  });

  it.each([PlayerRole.FAITHFUL, PlayerRole.TRAITOR])('o jogador (%s) só fica sabendo do dele, até sair do jogo', (role) => {
    // Quantas rodadas passaram por cada situação: ele pegou, outros pegaram, só outros pegaram.
    const seen = { mine: 0, others: 0, onlyOthers: 0 };
    for (let run = 0; run < 60; run++) {
      const { mission, events, holders } = play(def, run, { role });
      const mine = holders.includes(ME);
      const others = holders.some((id) => id !== ME);
      const view = visibleMission(mission, viewer({ role }));
      expect(holdersIn(view)).toEqual(mine ? [ME] : []);
      // Sem escudo dele, sabe só que alguém está protegido: nem quem nem quantos.
      expect(view.shieldsHidden).toBe(!mine && others);
      expect(aboutShields(visibleEvents(events, viewer({ role }))).map((e) => e.playerIds)).toEqual(mine ? [[ME]] : []);
      seen.mine += Number(mine);
      seen.others += Number(others);
      seen.onlyOthers += Number(others && !mine);

      for (const spectator of [viewer({ role, status: PlayerStatus.BANISHED }), viewer({ role, finished: true })]) {
        expect(holdersIn(visibleMission(mission, spectator))).toEqual(holders);
        expect(visibleEvents(events, spectator)).toEqual(events);
      }
    }
    for (const times of Object.values(seen)) expect(times).toBeGreaterThan(0);
  });

  it('com o escudo misterioso, nem quem assiste recebe os nomes', () => {
    const { mission, events } = Array.from({ length: 40 }, (_, run) => play(def, run, { shields: ShieldReveal.SECRET })).find((p) => p.holders.length)!;
    expect(aboutShields(events)).toEqual([]);
    for (const who of [viewer(), viewer({ mode: SeasonMode.AUTOMATIC }), viewer({ finished: true })]) {
      expect(visibleMission(mission, who)).toMatchObject({ rewards: [], shieldsHidden: true });
    }
  });
});

describe('escudos que não são segredo', () => {
  it('quem achou o escudo na pólvora e contou ao grupo não guarda segredo', () => {
    const gunpowder = MISSIONS.find((m) => m.key === 'gunpowder')!;
    const told = Array.from({ length: 40 }, (_, run) => play(gunpowder, run, { role: PlayerRole.FAITHFUL, tells: true })).filter((p) => p.holders.includes(ME));
    expect(told.length).toBeGreaterThan(0);
    for (const { mission, secret } of told) {
      expect(secret).not.toContain(ME);
      expect(holdersIn(visibleMission(mission, viewer()))).toEqual([ME]);
    }
  });

  it('na temporada manual, a tela recebe o que foi registrado', () => {
    const mission = Mission.create({ dayId: 'd', name: 'Barco' });
    mission.grantShield('a');
    mission.grantShield('b', true);
    expect(visibleMission(mission.toJSON(), viewer({ mode: SeasonMode.MANUAL }))).toEqual(mission.toJSON());
  });

  it('missão sem escudo nenhum não vira escudo misterioso', () => {
    const mission = Mission.create({ dayId: 'd', name: 'Barco', shieldsHidden: true });
    expect(visibleMission(mission.toJSON(), viewer())).toMatchObject({ rewards: [], shieldsHidden: false });
  });
});
