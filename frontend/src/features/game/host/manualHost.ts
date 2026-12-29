import { arrivalScene, conclaveScene, gatesOpen, hostRemark, seededRng, selectionScene, SHOULDER_TAP, shuffle, type HostLine, type HostMoment } from '@traitors/shared';
import type { GamePhase, SimulationEventKind } from '../../../domain/enums';
import type { DayHistory, GameState, HostProfile, SeasonHistory, SimulationEventRecord } from '../../../domain/models';

type Told = HostLine & { kind?: SimulationEventKind };

interface Situation {
  state: GameState;
  history: SeasonHistory;
  today: DayHistory;
  host: HostProfile;
}

/** O prêmio como quem apresenta diz: sem os centavos. */
function spokenPrize({ maxPrizePot, currency }: GameState['season']): string | null {
  return maxPrizePot ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(maxPrizePot) : null;
}

const cue = ({ state, today, host }: Situation) => ({ persona: host.persona, seed: state.season.id, turn: today.day.number });
const remark = (at: Situation, moment: HostMoment, extra: { victimId?: string; turn?: number } = {}): Told => hostRemark({ ...cue(at), moment, count: at.state.activePlayers.length, ...extra });
const traitorsIn = ({ state }: Situation) => state.activePlayers.filter((p) => p.role === 'TRAITOR');

function arrival({ state, host }: Situation): Told[] {
  const seed = state.season.id;
  // Ninguém tem comportamentos aqui: quem se adianta e quem se esconde saem no sorteio (o mesmo a cada vez).
  const playerIds = shuffle(seededRng(`${seed}:elenco`), state.activePlayers.map((p) => p.id));
  return [{ kind: 'NARRATION', text: gatesOpen(playerIds.length), playerIds: [] }, ...arrivalScene({ persona: host.persona, seed, playerIds, prize: spokenPrize(state.season) })];
}

/** As vendas e os passos; os toques no ombro e o depois só vêm quando os Traidores já foram escolhidos. */
function selection(at: Situation): Told[] {
  const { before, steps, after } = selectionScene({ persona: at.host.persona, seed: at.state.season.id, playerIds: at.state.activePlayers.map((p) => p.id) });
  const taps = traitorsIn(at).map((p): Told => ({ kind: 'SECRET', text: SHOULDER_TAP, playerIds: [p.id] }));
  return [...before, ...steps, ...(taps.length ? [...taps, ...after] : [])];
}

function breakfast(at: Situation): Told[] {
  const night = at.history.days.find((d) => d.day.number === at.today.day.number - 1)?.traitorsMeeting?.murder;
  return [night?.outcome === 'SUCCESS' ? remark(at, 'MURDER', { victimId: night.targetId }) : remark(at, 'NO_MURDER')];
}

/** Só o primeiro encontro na torre tem cena. */
function tower(at: Situation): Told[] {
  if (at.today.day.number > 1) return [];
  const { persona, seed } = cue(at);
  return conclaveScene({ persona, seed, traitors: traitorsIn(at).length }).map((line) => ({ ...line, isPrivate: true }));
}

function finalTable(at: Situation): Told[] {
  const rounds = at.today.roundTables.filter((t) => t.kind === 'ENDGAME').length;
  return [remark(at, rounds ? 'FIRE' : 'LAST_TABLE', { turn: at.today.day.number + rounds })];
}

function finale(at: Situation): Told[] {
  const winners = new Set(at.state.winners.map((w) => w.playerId));
  const traitorWon = at.history.players.some((p) => winners.has(p.id) && p.role === 'TRAITOR');
  return [remark(at, 'VERDICT'), ...(winners.size ? [remark(at, traitorWon ? 'TRAITORS_WIN' : 'FAITHFUL_WIN')] : [])];
}

const SCENES: Record<GamePhase, (at: Situation) => Told[]> = {
  ARRIVAL: arrival,
  TRAITOR_SELECTION: selection,
  BREAKFAST: breakfast,
  MISSION: (at) => [remark(at, 'MISSION')],
  ROUND_TABLE: (at) => [remark(at, 'TABLE')],
  TRAITORS_MEETING: tower,
  ENDGAME_ROUND_TABLE: finalTable,
  FINALE: finale,
};

/**
 * Temporada manual: nada é simulado, então o que quem apresenta diz na fase de agora é montado aqui, no formato dos
 * acontecimentos (e a tela conta do mesmo jeito). Sai só da temporada e do que já foi registrado: recarregar não muda nada.
 */
export function manualHostEvents(state: GameState, history: SeasonHistory): SimulationEventRecord[] {
  const { season, phase, day } = state;
  const today = history.days.find((d) => d.day.number === day);
  if (season.mode !== 'MANUAL' || !season.host || !phase || !today) return [];
  return SCENES[phase]({ state, history, today, host: season.host }).map(({ kind = 'HOST', ...line }, i) => ({
    id: `${today.day.id}:${phase}:${i}`,
    seasonId: season.id,
    dayId: today.day.id,
    phase,
    sequence: i + 1,
    kind,
    tone: null,
    createdAt: today.day.createdAt,
    ...line,
  }));
}
