import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { DayHistory, MissionRecord, Player } from '../../../domain/models';
import { DayChronicle } from './DayChronicle';

const players = [
  { id: 'a', name: 'Ana', status: 'ACTIVE' },
  { id: 'b', name: 'Bia', status: 'ACTIVE' },
] as Player[];
const reward = (playerId: string, hidden = false) => ({ id: playerId, missionId: 'm', playerId, rewardType: 'SHIELD' as const, hidden });

function chronicle(mission: Partial<MissionRecord>) {
  const day = {
    day: { id: 'd1', number: 1 },
    phases: [],
    missions: [{ id: 'm', dayId: 'd1', name: 'Barco', description: null, prizeAvailable: null, prizeEarned: 0, rewards: [], createdAt: '', ...mission }],
    roundTables: [],
    traitorsMeeting: null,
    events: [],
  } as unknown as DayHistory;
  render(<DayChronicle day={day} playersById={new Map(players.map((p) => [p.id, p]))} currency="BRL" />);
}

describe('crônica do dia: os escudos da missão', () => {
  it.each<[string, Partial<MissionRecord>, RegExp]>([
    ['ninguém ganhou', {}, /Ninguém ganhou escudo\./],
    ['quem ganhou à vista de todos e quem ficou escondido', { rewards: [reward('a'), reward('b', true)] }, /Escudos: Ana, \?\./],
    ['alguém está protegido, e quem olha não sabe quem', { shieldsHidden: true }, /Escudo misterioso\./],
  ])('%s', (_, mission, line) => {
    chronicle(mission);
    expect(screen.getByText(line)).toBeInTheDocument();
  });
});
