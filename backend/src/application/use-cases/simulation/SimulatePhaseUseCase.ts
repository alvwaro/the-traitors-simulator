import { IUseCase } from '../../contracts/IUseCase';
import { IUnitOfWork, Repositories } from '../../ports/IUnitOfWork';
import { GameStateOutput, HumanDecision, SimulateInput } from '../../dtos/GameDTOs';
import { Day, isEndgameDecided, Player, Season } from '../../../domain/entities';
import { GamePhase, SeasonStatus, SimulationEventKind } from '../../../domain/enums';
import { DomainError } from '../../../domain/errors/DomainError';
import { gameRng, pausedAt, roomChatter, seededRng, SimulationEngine, SimulationFlags } from '../../../domain/simulation';
import { hostOpening, presenterOf } from '../../services/hosting';
import { goTo, openingOf, ROOM_MOMENTS, secondPart, WatchedMoment } from '../../services/moments';
import { momentTitle, openMoment, phaseProgress, specialNow } from '../../services/progress';
import { buildPlayerView, roomsNow } from '../../services/playerView';
import { SimulationState } from '../../services/simulation';
import { loadActiveGame } from '../../services/gameGuards';
import { readGameState } from '../../services/gameState';
import { activeSim, appendPhaseEvents, ensureRelationships, moneyFormatter } from '../../services/simulation';
import { PhaseRecorders } from './strategies/PhaseSimulation';
import { PHASE_SIMULATIONS } from './strategies/phases';
import { simulationModeFor } from './strategies/SimulationMode';

export type { PhaseRecorders } from './strategies/PhaseSimulation';

/** Limite de segurança do "simular até o fim". */
const MAX_STEPS = 500;

/**
 * Temporada automática (ou modo Jogador): decide e registra a fase atual (votos, assassinato, missão...),
 * grava a narrativa e atualiza os relacionamentos. Com untilEnd, simula e avança até a final.
 *
 * Duas estratégias se combinam: a da fase (o que acontece em cada momento do dia, ver `strategies/phases`)
 * e a do modo (de onde vêm as decisões: da simulação ou do usuário, ver `strategies/SimulationMode`).
 */
export class SimulatePhaseUseCase implements IUseCase<SimulateInput, GameStateOutput> {
  constructor(
    private readonly uow: IUnitOfWork,
    private readonly recorders: PhaseRecorders,
  ) {}

  async execute(input: SimulateInput): Promise<GameStateOutput> {
    if (!input.untilEnd) {
      return this.uow.run(async (repos) => {
        await this.simulate(repos, input.seasonId, input.decision ?? {});
        return readGameState(repos, input.seasonId);
      });
    }

    for (let step = 0; step < MAX_STEPS; step++) {
      // Uma transação por fase: se algo falhar, o que já foi simulado fica salvo.
      const state = await this.uow.run(async (repos) => {
        const { season, day, phase } = await loadActiveGame(repos, input.seasonId);
        const players = await repos.players.findBySeason(season.id);
        if (players.some((p) => p.isHuman && p.isActive())) throw new DomainError('Você ainda está no jogo: cada decisão é sua, fase por fase');
        // A fase pode ter dois momentos: o que falta de cada um, na ordem.
        for (let progress = await phaseProgress(repos, season, day, phase, players); !progress.told || progress.watched?.next; ) {
          if (progress.watched?.next) await openMoment(repos, season, day, phase, progress.watched.next);
          await this.simulate(repos, input.seasonId, {});
          progress = await phaseProgress(repos, season, day, phase, await repos.players.findBySeason(season.id));
        }
        return this.recorders.advance.record(repos, { seasonId: input.seasonId });
      });
      if (state.season.status === SeasonStatus.FINISHED) return state;
    }
    throw new DomainError('A simulação passou do limite de fases sem terminar');
  }

  private async simulate(repos: Repositories, seasonId: string, decision: HumanDecision): Promise<void> {
    const { season, day, phase } = await loadActiveGame(repos, seasonId);
    if (!season.isAutomatic()) throw new DomainError('Esta temporada é manual: registre as fases pelos formulários');
    if (phase === GamePhase.FINALE) throw new DomainError('A temporada já terminou');

    const flags: SimulationFlags = { ...(season.simState as SimulationFlags) };
    // Cópia intocada: se a missão parar para perguntar ao jogador, nada do que ela mexeu é gravado.
    const before = structuredClone(season.simState) as SimulationFlags;
    const offer = flags.pendingOffer?.day === day.number ? flags.pendingOffer : undefined;
    // Mesa parada pelo jogador (o voto na revotação, o baú dele ou o perdão): continua de onde parou.
    const waiting = [flags.pendingRevote, flags.pendingChests, flags.pendingPardon].some((p) => p?.day === day.number);
    const roster = await repos.players.findBySeason(season.id);
    const { told, watched } = await phaseProgress(repos, season, day, phase, roster);
    if (watched?.next) throw new DomainError(`Antes, escolha: ${goTo(watched.next, specialNow(season, day.number, phase, roster)).toLowerCase()}`);
    if (told) {
      const active = roster.filter((p) => p.isActive()).length;
      const finalOpen = phase === GamePhase.ENDGAME_ROUND_TABLE && season.isPlayerMode() && !isEndgameDecided(await repos.roundTables.findByDay(day.id), active);
      if (!finalOpen && !offer && !waiting) throw new DomainError('Esta fase já foi simulada; avance para a próxima');
    }

    const rng = gameRng;
    const state = await ensureRelationships(repos, season.id, rng);
    const mode = simulationModeFor(season, state);
    const fresh = !told && !waiting && !offer;
    // A chegada, a mesa e a torre têm duas partes: quem segue para a próxima é o jogador.
    if (fresh && mode.playing) {
      const next = (await buildPlayerView(repos, season, state.players, day))?.moment?.next;
      if (next) throw new DomainError(`Antes, escolha: ${next.toLowerCase()}`);
    }

    const free = !!watched && ROOM_MOMENTS.includes(watched.key);
    // Nos momentos livres só a chegada usa as falas da biblioteca.
    const phrases = free && phase !== GamePhase.ARRIVAL ? [] : (await repos.phrases.findAll()).map((p) => p.toJSON()).sort((a, b) => a.id.localeCompare(b.id));
    // Missão, jantar e Círculo de Fogo com o jogador: sorteio com semente fixa, para cada resposta reproduzir o que já aconteceu.
    const special = specialNow(season, day.number, phase, state.players);
    const interactive = mode.playing && (phase === GamePhase.MISSION || !!special);
    const engine = new SimulationEngine({
      rng: interactive ? seededRng(`${season.id}:${day.number}:${special?.toLowerCase() ?? 'mission'}`) : rng,
      matrix: state.matrix,
      everyone: state.sim,
      activeIds: activeSim(state).map((p) => p.id),
      phrases,
      money: moneyFormatter(season.currency),
      day: day.number,
      chaos: season.chaos / 100,
      flags,
      humanId: state.players.find((p) => p.isHuman)?.id,
      dynamics: season.dynamics,
      presenter: presenterOf(season),
    });

    if (watched && free) {
      this.freeMoment(engine, season, day, phase, state, watched);
      await this.save(repos, season, day, phase, state, engine);
      return;
    }

    const strategy = PHASE_SIMULATIONS.get(phase);
    if (!strategy) throw new DomainError('Não há o que simular neste momento');
    mode.prepare(engine, state.matrix, day, phase);
    if (fresh) {
      // O que se falou nos cômodos longe do jogador no momento que acaba agora; e a fofoca anda.
      if (season.dynamics.ROOMS && mode.playing) this.chatter(season, day.number, phase, state, flags, engine);
      if (mode.playing && (phase === GamePhase.MISSION || phase === GamePhase.ROUND_TABLE)) engine.gossip();
      if (mode.playing && phase === GamePhase.TRAITORS_MEETING && day.number === 1) engine.firstAlliances();
      await this.titleScene(repos, season, day, phase, state.players, engine);
    }
    await strategy.run({ repos, recorders: this.recorders, season, day, state, engine, flags, offer, decision, mode });
    if (fresh && phase === GamePhase.BREAKFAST) engine.gossip();

    if (interactive && pausedAt(flags, day.number, phase)) {
      // Cena parada na escolha do jogador: só a pergunta (e o que já foi narrado) fica guardada.
      const paused = await repos.seasons.findById(season.id, { forUpdate: true });
      if (paused) {
        paused.recordSimState({ ...before, pendingMission: flags.pendingMission });
        await repos.seasons.update(paused);
      }
      return;
    }

    await this.save(repos, season, day, phase, state, engine);
  }

  /** Grava o que a simulação mudou: sentimentos, a memória da temporada e a narrativa. */
  private async save(repos: Repositories, season: Season, day: Day, phase: GamePhase, state: SimulationState, engine: SimulationEngine): Promise<void> {
    await repos.relationships.saveMany(season.id, state.matrix.changed());
    // Recarrega: registrar a fase pode ter mudado a temporada (final, vencedores...).
    const current = await repos.seasons.findById(season.id, { forUpdate: true });
    if (current) {
      current.recordSimState({ ...engine.flags });
      await repos.seasons.update(current);
    }
    await appendPhaseEvents(repos, { seasonId: season.id, dayId: day.id, phase }, engine.events);
  }

  /** Quem assiste a um momento livre (manhã, tarde ou noite no castelo): o que se falou em cada cômodo. */
  private freeMoment(engine: SimulationEngine, season: Season, day: Day, phase: GamePhase, state: SimulationState, { key, since }: WatchedMoment): void {
    const special = specialNow(season, day.number, phase, state.players);
    // O segundo momento da fase já foi aberto por quem seguiu até ele.
    if (since === 0) engine.narrator.events.push(momentTitle(key, true, day.number, special));
    engine.freeMoment(roomsNow(season, day.number, phase, activeSim(state)), openingOf(key, day.number, special));
    if (phase === GamePhase.TRAITORS_MEETING && day.number === 1) engine.firstAlliances();
  }

  /** O título da cena, nas fases com dois momentos (a chegada abre com a cena; as outras, com o momento livre), e a fala de quem apresenta. */
  private async titleScene(repos: Repositories, season: Season, day: Day, phase: GamePhase, players: readonly Player[], engine: SimulationEngine): Promise<void> {
    const key = phase === GamePhase.ARRIVAL ? 'ARRIVAL' : secondPart(phase);
    if (!key) return;
    const human = players.find((p) => p.isHuman && p.isActive());
    const special = specialNow(season, day.number, phase, players);
    const title = momentTitle(key, !human || human.isTraitor(), day.number, special);
    const opened = (await repos.simulationEvents.findByDay(day.id)).some((e) => e.phase === phase && e.toJSON().kind === SimulationEventKind.MOMENT && e.toJSON().text === title.text);
    if (!opened) engine.narrator.events.push(title, ...hostOpening(season, day.number, key, special, players));
  }

  /**
   * Cômodos do castelo: conversas nos cômodos longe do jogador, no momento livre que acaba agora (depois da
   * chegada, do café, da missão ou da mesa redonda). Sorteio com semente: a missão interativa, que roda de novo
   * a cada resposta, vê sempre as mesmas conversas.
   */
  private chatter(season: Season, day: number, phase: GamePhase, state: SimulationState, flags: SimulationFlags, engine: SimulationEngine): void {
    const moment = ROOM_MOMENT_ENDING[phase];
    if (!moment) return;
    const human = state.sim.find((p) => p.id === state.players.find((x) => x.isHuman)?.id);
    if (!human) return;
    const npcs = activeSim(state).filter((p) => p.id !== human.id);
    const placement = roomsNow(season, day, moment, npcs);
    const here = flags.human?.room;
    const humanRoom = here?.day === day && here.phase === moment ? here.roomId : undefined;
    const events = roomChatter({ rng: seededRng(`${season.id}:${day}:${phase}:chatter`), matrix: state.matrix, store: flags, placement, npcs, human, humanRoom });
    engine.narrator.events.push(...events);
  }
}

/** A simulação desta fase encerra o momento livre (com cômodos) de qual fase. */
const ROOM_MOMENT_ENDING: Partial<Record<GamePhase, GamePhase>> = {
  [GamePhase.TRAITOR_SELECTION]: GamePhase.ARRIVAL,
  [GamePhase.MISSION]: GamePhase.MISSION,
  [GamePhase.ROUND_TABLE]: GamePhase.ROUND_TABLE,
  [GamePhase.TRAITORS_MEETING]: GamePhase.TRAITORS_MEETING,
};
