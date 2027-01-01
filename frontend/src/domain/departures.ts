import type { PlayerStatus } from './enums';
import type { Player, SeasonHistory, SimulationEventRecord } from './models';

/** Como alguém aparece num acontecimento: com a situação que tinha naquele ponto da história. */
export type AsOf = (player: Player, event: SimulationEventRecord) => Player;

/**
 * O acontecimento em que a mesa bane alguém (ver SimulationEngine.finishVote no backend). Na reta final não há
 * revelação de papel, mas a frase é a mesma. As falas ficam de fora: qualquer um pode comentar um banimento.
 */
export const tellsBanishment = ({ kind, text }: SimulationEventRecord): boolean => (kind === 'REVEAL' || kind === 'NARRATION') && text.includes('{user} foi banido(a)');

/** O acontecimento que conta a saída de cada um (a frase começa por quem saiu, ver SimulationEngine no backend). */
const TELLS_DEPARTURE: Partial<Record<PlayerStatus, (event: SimulationEventRecord) => boolean>> = {
  MURDERED: (e) => e.kind === 'MURDER',
  BANISHED: tellsBanishment,
  WITHDRAWN: (e) => e.text.includes('{user} reuniu todos no salão e anunciou que vai deixar o castelo'),
};

/**
 * Sem spoiler: o X de quem saiu só aparece a partir do acontecimento que conta a saída; nas falas de antes
 * (os debates da mesa, os caixões na cripta, as conversas de outros dias), a pessoa ainda está no jogo.
 * Se a narrativa ainda não contou a saída (a vítima desta noite, antes do café), vale até o fim daquele dia.
 */
export function castAsOf({ days, players }: Pick<SeasonHistory, 'days' | 'players'>): AsOf {
  const events = days.flatMap((d) => d.events);
  const position = new Map(events.map((e, i) => [e.id, i]));
  const leftAt = new Map<string, number>();
  for (const p of players) {
    if (p.status === 'ACTIVE') continue;
    const told = events.findIndex((e) => e.playerIds[0] === p.id && TELLS_DEPARTURE[p.status]?.(e));
    leftAt.set(p.id, told >= 0 ? told : events.findLastIndex((e) => e.dayId === p.eliminatedDayId) + 1);
  }
  return (player, event) => {
    const left = leftAt.get(player.id);
    const at = position.get(event.id);
    return left === undefined || at === undefined || at >= left ? player : { ...player, status: 'ACTIVE' };
  };
}
