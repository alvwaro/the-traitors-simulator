import { conclaveScene, hostRemark, type HostMoment } from '@traitors/shared';
import { Player, Season } from '../../domain/entities';
import { hostEvent, isFuneralDay, NarratedEvent, Presenter, SimulationFlags, SpecialMoment } from '../../domain/simulation';
import type { MomentKey } from './moments';
import { moneyFormatter } from './simulation';

/** Quem apresenta a temporada, como a simulação usa (undefined: ninguém). */
export function presenterOf(season: Season): Presenter | undefined {
  if (!season.host) return undefined;
  return { persona: season.host.persona, seed: season.id, prize: season.maxPrizePot ? moneyFormatter(season.currency)(season.maxPrizePot) : null };
}

/** O que há a dizer na abertura deste momento (null: quem apresenta não aparece, ou a cena já tem as falas dela). */
function remarkFor(season: Season, day: number, key: MomentKey, special: SpecialMoment | null): HostMoment | null {
  if (key === 'TABLE') return special === 'FIRE_CIRCLE' ? 'FIRE_CIRCLE' : 'TABLE';
  if (key === 'NIGHT') return special === 'DINNER' ? 'DINNER' : null;
  if (key !== 'MISSION') return null;
  if (isFuneralDay(season.simState as SimulationFlags, day)) return 'FUNERAL';
  return season.isEndgame() ? 'FINAL_MISSION' : 'MISSION';
}

/**
 * Quem apresenta abre o momento: uma fala só, para o jogo continuar sendo dos jogadores. A exceção é o primeiro
 * encontro na torre, uma cena curta que só os Traidores veem.
 */
export function hostOpening(season: Season, day: number, key: MomentKey, special: SpecialMoment | null, players: readonly Player[]): NarratedEvent[] {
  const presenter = presenterOf(season);
  if (!presenter) return [];
  if (key === 'NIGHT' && day === 1) {
    const playerIds = players.filter((p) => p.isActive() && p.isTraitor()).map((p) => p.id);
    return conclaveScene({ ...presenter, traitors: playerIds.length }).map((line) => hostEvent({ ...line, playerIds, isPrivate: true }));
  }
  const moment = remarkFor(season, day, key, special);
  return moment ? [hostEvent(hostRemark({ ...presenter, moment, turn: day }))] : [];
}
