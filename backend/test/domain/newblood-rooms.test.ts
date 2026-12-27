import { CASTLE_ROOMS, PARDON_MAX_PLAYERS, PARDON_MIN_PLAYERS } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import { GamePhase, PlayerRole, SimulationEventKind } from '../../src/domain/enums';
import { isPardonMissionDay } from '../../src/domain/simulation/finale';
import { pardonMissionFor } from '../../src/domain/simulation/missions/catalog';
import { fillMissingRelationships, RelationshipMatrix } from '../../src/domain/simulation/RelationshipMatrix';
import { seededRng } from '../../src/domain/simulation/random';
import { peopleIn, placeInRooms, voiceIn } from '../../src/domain/simulation/rooms';
import { SimulationEngine, SimulationFlags } from '../../src/domain/simulation/SimulationEngine';
import { SimPlayer, traitsOf } from '../../src/domain/simulation/traits';

function cast(size: number, traitors = 2): SimPlayer[] {
  const tags = [{ sociability: 40 }, { deception: 40 }, { paranoia: 45 }, { influence: 40 }, { aggression: 40 }, {}];
  return Array.from({ length: size }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    role: i < traitors ? PlayerRole.TRAITOR : PlayerRole.FAITHFUL,
    behaviorIds: [],
    traits: traitsOf([tags[i % tags.length]]),
  }));
}

function engineFor(players: SimPlayer[], seed: string, flags: SimulationFlags, humanId?: string): SimulationEngine {
  const matrix = new RelationshipMatrix();
  fillMissingRelationships(matrix, players, seededRng(`m:${seed}`), 0.3);
  return new SimulationEngine({ rng: seededRng(seed), matrix, everyone: players, activeIds: players.map((p) => p.id), phrases: [], money: (n) => `$${n}`, day: 5, flags, humanId });
}

describe('a missão dos espantalhos (New Blood)', () => {
  it('sai uma vez, no meio do jogo, e dá o poder a quem não levou coração', () => {
    expect(isPardonMissionDay({}, 5, PARDON_MIN_PLAYERS)).toBe(true);
    expect(isPardonMissionDay({}, 5, PARDON_MAX_PLAYERS + 1)).toBe(false);
    expect(isPardonMissionDay({}, 5, PARDON_MIN_PLAYERS - 1)).toBe(false);
    expect(isPardonMissionDay({}, 2, PARDON_MIN_PLAYERS)).toBe(false);
    expect(isPardonMissionDay({ pardon: { day: 4, holderId: 'x' } }, 5, PARDON_MIN_PLAYERS)).toBe(false);
    expect(pardonMissionFor('UK_S1').prizeAvailable).toBeLessThan(pardonMissionFor('US_S1').prizeAvailable);

    for (let seed = 0; seed < 30; seed++) {
      const players = cast(10);
      const flags: SimulationFlags = {};
      const engine = engineFor(players, `espantalhos${seed}`, flags);
      const out = engine.mission(pardonMissionFor('US_S3'));
      expect(out.prizeEarned).toBeLessThanOrEqual(pardonMissionFor('US_S3').prizeAvailable);
      const holder = flags.pardon!.holderId;
      expect(flags.pardon!.day).toBe(5);
      const knocked = engine.events.filter((e) => e.text.includes('achou um coração negro e jogou no barril')).map((e) => e.playerIds[1]);
      expect(knocked.length).toBeGreaterThan(0);
      expect(knocked).not.toContain(holder);
      // Só o público sabe quem ganhou o poder: o segredo cita o vencedor.
      const secret = engine.events.find((e) => e.kind === SimulationEventKind.SECRET && e.text.includes('Poder do Perdão'));
      expect(secret?.playerIds).toEqual([holder]);
    }
  });

  it('no modo Jogador, pergunta onde procurar e, achando um coração, em qual barril jogar', () => {
    const players = cast(10);
    const asked = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const answers: string[] = [];
      for (let step = 0; step < 6; step++) {
        const out = engineFor(players, `jog${seed}`, {}, 'p5').mission(pardonMissionFor('US_S3'), answers);
        if (!out.pending) break;
        asked.add(out.pending.question.id);
        if (out.pending.question.id === 'scarecrow-field') answers.push('HILL');
        else answers.push(out.pending.question.options[0].id);
      }
    }
    expect([...asked].sort()).toEqual(['scarecrow-field', 'scarecrow-heart']);
  });
});

describe('cômodos do castelo', () => {
  it('espalha todos pelos cômodos abertos, sem cômodo vazio e respeitando a capacidade', () => {
    for (const size of [1, 2, 5, 9, 14, 21]) {
      const people = cast(size);
      const placement = placeInRooms('temporada', 3, GamePhase.ROUND_TABLE, people, [{ id: 'a', memberIds: ['p0', 'p1', 'p2'] }]);
      expect(Object.keys(placement.where).sort()).toEqual(people.map((p) => p.id).sort());
      expect(new Set(placement.open).size).toBe(placement.open.length);
      for (const room of placement.open) {
        const inside = peopleIn(placement, room);
        expect(inside.length).toBeGreaterThan(0);
        expect(inside.length).toBeLessThanOrEqual(CASTLE_ROOMS.find((r) => r.id === room)!.capacity);
        expect(inside).toContain(voiceIn(placement, room, people));
      }
    }
  });

  it('a mesma semente dá a mesma distribuição; no café, o salão do café está sempre aberto', () => {
    const people = cast(12);
    expect(placeInRooms('s', 4, GamePhase.MISSION, people)).toEqual(placeInRooms('s', 4, GamePhase.MISSION, people));
    for (let day = 1; day < 12; day++) expect(placeInRooms('s', day, GamePhase.BREAKFAST, people).open[0]).toBe('BREAKFAST_ROOM');
  });
});
