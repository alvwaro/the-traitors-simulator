import { COFFIN_FIRST_DAY, COFFIN_MIN_PLAYERS, FINAL_PLAYERS, LATE_ARRIVAL_CAST_LEFT, LATE_ARRIVAL_FIRST_DAY, LATE_ARRIVAL_GAP, PARDON_FIRST_DAY, PARDON_MAX_PLAYERS, PARDON_MIN_PLAYERS, SEER_MAX_PLAYERS } from '../rules';
import { GamePhase } from '../enums';
import type { PendingMission, SimulationFlags } from './SimulationEngine';

/**
 * Regras da reta final e das reviravoltas da 3ª temporada, usadas pelo motor e pela tela do jogador
 * (que precisa saber antes o que a noite pede).
 */

/** Com poucos jogadores, os assassinatos acabam: o jogo se decide à mesa. */
export function murdersOver(activeCount: number): boolean {
  return activeCount <= FINAL_PLAYERS;
}

/**
 * A noite dos caixões ("Nail in a Coffin", EUA T3): uma vez por temporada, na primeira noite possível,
 * os traidores escolhem três nomes e um deles é assassinado à vista de todos.
 * `enabled` diz se a temporada tem essa dinâmica (COFFINS).
 */
export function isCoffinNight(flags: SimulationFlags, day: number, activeCount: number, enabled: boolean): boolean {
  return enabled && !flags.coffins && flags.noMurderDay !== day && day >= COFFIN_FIRST_DAY && activeCount >= COFFIN_MIN_PLAYERS && flags.dungeon?.day !== day && flags.poisonArmedDay !== day;
}

/**
 * Esta noite não há torre: há o jantar do veneno (EUA T2, "Murder in Plain Sight"). A missão do cemitério arma a
 * taça, uma vez por temporada, e é preciso haver quem envenene e assassinatos ainda valendo.
 */
export function isDinnerNight(flags: SimulationFlags, day: number, activeCount: number, traitorCount: number): boolean {
  return flags.poisonArmedDay === day && !flags.dinner && flags.poisonDay === undefined && !murdersOver(activeCount) && traitorCount > 0 && traitorCount < activeCount;
}

/** Alguém bebeu o veneno no jantar de ontem e a missão de hoje (o funeral) decide se ele(a) se salva. */
export function isFuneralDay(flags: SimulationFlags, day: number): boolean {
  return flags.dinner?.day === day - 1 && flags.dinner.saved === undefined;
}

/** Hoje não há mesa redonda: quem ganhou os escudos na floresta começa o Círculo de Fogo. */
export function isFireCircleDay(flags: SimulationFlags, day: number): boolean {
  return flags.fireCircle?.day === day;
}

/** O que hoje toma o lugar da fase de sempre: o jantar do veneno (na noite) ou o Círculo de Fogo (na mesa redonda). */
export type SpecialMoment = 'DINNER' | 'FIRE_CIRCLE';

export function specialMoment(flags: SimulationFlags, day: number, phase: GamePhase | null, activeCount: number, traitorCount: number): SpecialMoment | null {
  if (phase === GamePhase.ROUND_TABLE && isFireCircleDay(flags, day)) return 'FIRE_CIRCLE';
  if (phase === GamePhase.TRAITORS_MEETING && (flags.dinner?.day === day || isDinnerNight(flags, day, activeCount, traitorCount))) return 'DINNER';
  return null;
}

/** A pergunta ao jogador que esta fase deixou no ar (missão, jantar ou Círculo de Fogo). */
export function pausedAt(flags: SimulationFlags, day: number, phase: GamePhase | null): PendingMission | undefined {
  const pending = flags.pendingMission;
  // Missões paradas antes de existirem outras fases com perguntas não guardavam a fase.
  return pending?.day === day && (pending.phase ?? GamePhase.MISSION) === phase ? pending : undefined;
}

/** A missão de hoje é a do Vidente (uma vez, perto da final). */
export function isSeerMissionDay(flags: SimulationFlags, day: number, activeCount: number): boolean {
  return !flags.seer && day >= 3 && activeCount > FINAL_PLAYERS && activeCount <= SEER_MAX_PLAYERS;
}

/** A missão de hoje é a dos espantalhos, que dá o Poder do Perdão (uma vez, no meio do jogo). */
export function isPardonMissionDay(flags: SimulationFlags, day: number, activeCount: number): boolean {
  return !flags.pardon && day >= PARDON_FIRST_DAY && activeCount >= PARDON_MIN_PLAYERS && activeCount <= PARDON_MAX_PLAYERS;
}

/**
 * Alguém novo entra na mesa redonda de hoje? Uma pessoa por vez, no meio do jogo. `arrivals`: quantas a temporada
 * prevê (0: sem a dinâmica); `castSize`: o elenco do primeiro dia.
 */
export function isArrivalDay(flags: SimulationFlags, day: number, activeCount: number, castSize: number, arrivals: number): boolean {
  const came = flags.arrivals ?? [];
  const last = came.at(-1);
  if (came.length >= arrivals || isFireCircleDay(flags, day) || day < LATE_ARRIVAL_FIRST_DAY) return false;
  if (last && day - last.day < LATE_ARRIVAL_GAP) return false;
  return activeCount > FINAL_PLAYERS && activeCount <= Math.round(castSize * LATE_ARRIVAL_CAST_LEFT);
}

/** Esta noite o Vidente escolhe com quem jantar. */
export function seerDinnerTonight(flags: SimulationFlags, day: number): boolean {
  return flags.seer?.day === day && !flags.seer.guestId;
}

/** No café, o Vidente ainda não contou o que viu no jantar de ontem. */
export function seerNewsToday(flags: SimulationFlags, day: number): boolean {
  return flags.seer?.day === day - 1 && !!flags.seer.guestId && !flags.seer.announced;
}
