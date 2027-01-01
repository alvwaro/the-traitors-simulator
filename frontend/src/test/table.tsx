import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { SimulationEventKind } from '../domain/enums';
import type { GameState, Player, SeasonHistory, SimulationEventRecord } from '../domain/models';
import { GameProvider } from '../features/game/context/GameContext';

/** Uma mesa pequena, de nomes curtos. O id de cada um é o próprio nome. */
export const PEOPLE: readonly Player[] = ['Ana', 'Bia', 'Caio', 'Davi', 'Eva'].map((name) => ({
  id: name,
  name,
  seasonId: 's',
  characterId: null,
  isHuman: false,
  imageUrl: null,
  behaviorIds: [],
  role: 'FAITHFUL',
  isOriginalTraitor: false,
  status: 'ACTIVE',
  eliminatedDayId: null,
  createdAt: '2026-01-01T00:00:00Z',
}));

let sequence = 0;
/** Um acontecimento da mesa, com os nomes nos lugares de {user}, {user1}... */
export function told(kind: SimulationEventKind, text: string, ...playerIds: string[]): SimulationEventRecord {
  sequence++;
  return { id: `e${sequence}`, seasonId: 's', dayId: 'd', phase: 'ROUND_TABLE', sequence, kind, tone: null, text, playerIds, createdAt: '2026-01-01T00:00:00Z' };
}

export const vote = (voter: string, target: string) => told('VOTE', '{user} votou em {user1}.', voter, target);
/** O que alguém joga no Fogo da Verdade: encerrar o jogo ou banir mais alguém. */
export const burn = (voter: string, ends: boolean) => told('VOTE', `{user} jogou no fogo: ${ends ? 'encerrar o jogo' : 'banir mais alguém'}.`, voter);

/** Monta só uma cena, com essa gente à mesa e sem a API: o teste manda no relógio. */
export function renderAtTable(scene: ReactElement) {
  const state = { season: { mode: 'AUTOMATIC', host: null }, phase: 'ROUND_TABLE', day: 3, activePlayers: PEOPLE, player: null } as unknown as GameState;
  const history = { days: [], players: PEOPLE } as unknown as SeasonHistory;
  return render(
    <GameProvider seasonId="s" state={state} history={history} phrases={[]} refresh={() => undefined}>
      {scene}
    </GameProvider>,
  );
}
