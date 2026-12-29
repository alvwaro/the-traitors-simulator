import { Day, Season } from '../../../../domain/entities';
import { EndgameChoice, GamePhase, MurderOutcome, PlayerStatus, RecruitmentOutcome, RoundTableKind, SeasonStatus, ShieldReveal } from '../../../../domain/enums';
import {
  EndgameRound,
  finaleFor,
  funeralFor,
  HumanEndgameChoice,
  isDinnerNight,
  isFinalTableRound,
  isFireCircleDay,
  isFuneralDay,
  isPardonMissionDay,
  isSeerMissionDay,
  MeetingDecision,
  MissionDefinition,
  missionFor,
  murdersOver,
  NightNews,
  pausedAt,
  pardonMissionFor,
  RecruitmentContext,
  ScenePause,
  ScheduledMission,
  seerMissionFor,
  SimulationEngine,
  SimulationFlags,
} from '../../../../domain/simulation';
import { DomainError } from '../../../../domain/errors/DomainError';
import { LAST_TWO } from '../../../../domain/rules';
import { Repositories } from '../../../ports/IUnitOfWork';
import { activeSim } from '../../../services/simulation';
import { PhaseContext, PhaseSimulation } from './PhaseSimulation';

/**
 * As respostas que o jogador já deu nesta cena (missão, jantar ou Círculo de Fogo), com a de agora. Cada resposta faz
 * a cena rodar de novo, com os mesmos sorteios, até a próxima pergunta.
 */
function sceneAnswers({ flags, day, decision }: PhaseContext, phase: GamePhase): string[] {
  const pending = pausedAt(flags, day.number, phase);
  if (!pending) return [];
  const answer = decision.missionAnswer;
  if (!answer || !pending.question.options.some((o) => o.id === answer)) throw new DomainError('Escolha uma das opções');
  return [...pending.answers, answer];
}

/** A cena parou para perguntar: guarda a pergunta e o que já foi narrado (quem chama descarta o resto). */
function pauseScene(flags: SimulationFlags, engine: SimulationEngine, day: number, phase: GamePhase, answers: readonly string[], pause: ScenePause): void {
  flags.pendingMission = { day, phase, answers: answers.slice(0, pause.answered), question: pause.question, preview: engine.events.map((e) => ({ ...e })) };
}

/** Chegada: primeiras impressões, conversas de canto e as primeiras alianças. */
export class ArrivalSimulation implements PhaseSimulation {
  readonly phase = GamePhase.ARRIVAL;
  run({ engine }: PhaseContext): Promise<void> {
    engine.arrival();
    return Promise.resolve();
  }
}

/** Meia-noite: o toque no ombro. */
export class TraitorSelectionSimulation implements PhaseSimulation {
  readonly phase = GamePhase.TRAITOR_SELECTION;
  async run({ engine, recorders, repos, season }: PhaseContext): Promise<void> {
    await recorders.selectTraitors.record(repos, { seasonId: season.id, traitorIds: engine.selectTraitors(season.humanRole) });
  }
}

/** Café da manhã: a chegada ao salão, a revelação da noite e quem desistiu do jogo. */
export class BreakfastSimulation implements PhaseSimulation {
  readonly phase = GamePhase.BREAKFAST;
  async run({ engine, recorders, repos, season, day, state, decision, mode }: PhaseContext): Promise<void> {
    // Com poucos jogadores, este é o último dia: sem assassinatos, missão final, última mesa e Fogo da Verdade.
    const final = season.status === SeasonStatus.IN_PROGRESS && murdersOver(activeSim(state).length);
    const { withdrawnId } = engine.breakfast(await this.lastNight(repos, season, day), { final, seerAnnouncement: mode.seerAnnouncement(decision) });
    const leaving = withdrawnId ? state.players.find((p) => p.id === withdrawnId) : undefined;
    if (leaving) {
      leaving.eliminate(PlayerStatus.WITHDRAWN, day.id);
      await repos.players.update(leaving);
    }
    if (final && activeSim(state).length >= 2) await recorders.startEndgame.record(repos, { seasonId: season.id });
  }

  /** O que aconteceu na reunião dos traidores de ontem (revelado no café da manhã). */
  private async lastNight(repos: Repositories, season: Season, day: Day): Promise<NightNews> {
    const yesterday = await repos.days.findBySeasonAndNumber(season.id, day.number - 1);
    const meeting = yesterday ? await repos.traitorMeetings.findByDay(yesterday.id) : null;
    if (!meeting) return {};
    const murder = meeting.murder;
    return {
      murderedId: murder?.outcome === MurderOutcome.SUCCESS ? murder.targetId : null,
      savedId: murder?.outcome === MurderOutcome.BLOCKED_BY_SHIELD ? murder.targetId : null,
      recruitedIds: meeting.recruitments.filter((r) => r.outcome === RecruitmentOutcome.ACCEPTED).map((r) => r.targetId),
      declinedIds: meeting.recruitments.filter((r) => r.outcome === RecruitmentOutcome.DECLINED && !r.isUltimatum).map((r) => r.targetId),
    };
  }
}

/** Missão do dia: cada um joga pelas próprias habilidades; o prêmio respeita o teto do pote. */
export class MissionSimulation implements PhaseSimulation {
  readonly phase = GamePhase.MISSION;
  async run(ctx: PhaseContext): Promise<void> {
    const { engine, recorders, repos, season, day, state, flags } = ctx;
    // Temporadas que começaram antes de o roteiro contar as próprias missões seguem de onde estavam.
    const played = flags.missionsPlayed ?? (await repos.missions.countBySeason(season.id));
    const next = missionFor(played, season);
    const special = this.specialMission(season, day, flags, activeSim(state).length, next);
    const { mission: def, shields } = special ?? next;
    const answers = sceneAnswers(ctx, this.phase);
    const outcome = engine.mission(def, answers, shields);
    if (outcome.pending) {
      pauseScene(flags, engine, day.number, this.phase, answers, outcome.pending);
      return;
    }
    delete flags.pendingMission;
    flags.missionsPlayed = special ? played : played + 1;
    const pot = await repos.prizes.getPrizePot(season.id);
    const room = season.maxPrizePot === null ? Infinity : Math.max(0, season.maxPrizePot - pot);
    await recorders.mission.record(repos, {
      seasonId: season.id,
      name: def.name,
      description: def.description,
      prizeAvailable: def.prizeAvailable,
      prizeEarned: Math.min(outcome.prizeEarned, room),
      shieldedPlayerIds: outcome.shieldIds,
      hiddenShieldPlayerIds: outcome.secretShieldIds,
      shieldsHidden: outcome.shieldsHidden,
    });
    // O funeral que erra o nome termina com um caixão fechado, à vista de todos.
    const killed = outcome.killedId ? state.players.find((p) => p.id === outcome.killedId) : undefined;
    if (killed) {
      killed.eliminate(PlayerStatus.MURDERED, day.id);
      await repos.players.update(killed);
    }
  }

  /**
   * As missões fora da lista do roteiro: a do último dia, o funeral de quem bebeu o veneno na véspera e as que duas dinâmicas trazem (a do Vidente, perto da
   * final, e a dos espantalhos, no meio do jogo, que vale o Poder do Perdão). Nos outros dias, a próxima da lista.
   */
  private specialMission(season: Season, day: Day, flags: SimulationFlags, active: number, next: ScheduledMission): ScheduledMission | null {
    const special = (mission: MissionDefinition): ScheduledMission => ({ mission, shields: ShieldReveal.SEASON });
    if (season.isEndgame()) return special(finaleFor(season));
    // Se o funeral já é a próxima da lista (a ordem do programa), ele conta como a missão do roteiro.
    if (isFuneralDay(flags, day.number)) return next.mission.key === 'funeral' ? null : special(funeralFor(season.missionPool));
    if (season.dynamics.SEER && isSeerMissionDay(flags, day.number, active)) return special(seerMissionFor(season.missionPool));
    if (season.dynamics.PARDON && isPardonMissionDay(flags, day.number, active)) return special(pardonMissionFor(season.missionPool));
    return null;
  }
}

/**
 * Mesa redonda: debate, votos e o banimento. A mesa para pelo jogador quando precisa dele: o voto na revotação
 * de um empate (se ele vota), o baú dele nos Baús do Acaso (se ele empatou) e o Poder do Perdão (se é dele).
 * Com o perdão, a mesa termina sem banimento. No dia das duplas na floresta não há mesa: há o Círculo de Fogo.
 */
export class RoundTableSimulation implements PhaseSimulation {
  readonly phase = GamePhase.ROUND_TABLE;
  async run(ctx: PhaseContext): Promise<void> {
    const { engine, recorders, repos, season, day, flags, decision, mode } = ctx;
    if (isFireCircleDay(flags, day.number)) {
      const answers = sceneAnswers(ctx, this.phase);
      const { pending } = engine.fireCircle(answers);
      if (pending) pauseScene(flags, engine, day.number, this.phase, answers, pending);
      else delete flags.pendingMission;
      return;
    }
    const tie = pendingTie(flags, day, 'ROUND_TABLE');
    const chests = flags.pendingChests?.day === day.number && flags.pendingChests.table === 'ROUND_TABLE' ? flags.pendingChests : undefined;
    const pardon = flags.pendingPardon?.day === day.number ? flags.pendingPardon : undefined;
    let voteTargetId: string | undefined;
    if (tie) voteTargetId = mode.revote(decision, tie.tiedIds);
    else if (!chests && !pardon) voteTargetId = mode.vote(decision);
    const result = engine.roundTable({ voteTargetId, chest: mode.chest(decision, chests), pardon: mode.pardon(decision, pardon) });
    if (!result) return;
    await recorders.roundTable.record(repos, {
      seasonId: season.id,
      banishedPlayerId: result.banishedId,
      pardonedPlayerId: result.pardonedId ?? null,
      votes: result.votes,
      chests: result.chests,
    });
  }
}

/** Empate desta mesa esperando o voto do jogador na revotação. */
function pendingTie(flags: SimulationFlags, day: Day, table: 'ROUND_TABLE' | 'ENDGAME') {
  const tie = flags.pendingRevote;
  return tie?.day === day.number && tie.table === table ? tie : undefined;
}

/** Mesa final: rodadas de "encerrar ou banir de novo" (com o jogador, uma rodada por vez). */
export class EndgameSimulation implements PhaseSimulation {
  readonly phase = GamePhase.ENDGAME_ROUND_TABLE;

  /**
   * O que o jogador decidiu nesta rodada: na última mesa (ou na revotação), só o voto;
   * no Fogo da Verdade, "encerrar ou banir" e o voto.
   */
  private humanChoice(vote: string | undefined, voteOnly: boolean, fire: () => HumanEndgameChoice | undefined): HumanEndgameChoice | undefined {
    if (!voteOnly) return fire();
    return vote ? { choice: EndgameChoice.BANISH_AGAIN, voteTargetId: vote } : undefined;
  }

  async run({ engine, recorders, repos, season, day, state, flags, decision, mode }: PhaseContext): Promise<void> {
    // Baús do Acaso com o jogador entre os empatados: só falta o baú dele.
    const chests = flags.pendingChests?.day === day.number && flags.pendingChests.table === 'ENDGAME' ? flags.pendingChests : undefined;
    if (chests) {
      await this.record(engine.endgame({ choice: EndgameChoice.BANISH_AGAIN, chest: mode.chest(decision, chests) }), { repos, recorders, season });
      return;
    }
    // Continuando um empate, o jogador só escolhe em quem vota na revotação.
    const tie = pendingTie(flags, day, 'ENDGAME');
    // Com dois, não há escolha: o jogo acaba.
    if (activeSim(state).length <= LAST_TWO) {
      await this.record(engine.endgame(), { repos, recorders, season });
      return;
    }
    // Fogo da Verdade já revelado, sem unanimidade: falta só o voto do jogador no banimento.
    const fire = flags.pendingFire?.day === day.number ? flags.pendingFire : undefined;
    const revote = tie ? mode.revote(decision, tie.tiedIds) : undefined;
    const played = (await repos.roundTables.findByDay(day.id)).filter((t) => t.kind === RoundTableKind.ENDGAME).length;
    // A última mesa redonda é um voto simples; o Fogo da Verdade pede primeiro "encerrar ou banir" e, se preciso, o voto.
    const lastTable = !tie && !fire && isFinalTableRound(played + 1, activeSim(state).length);
    const vote = lastTable || fire ? mode.vote(decision) : revote;
    const choice = this.humanChoice(vote, !!tie || lastTable || !!fire, () => mode.finalChoice(decision));
    await this.record(engine.endgame(choice, played + 1), { repos, recorders, season });
  }

  private async record(rounds: readonly EndgameRound[], { repos, recorders, season }: Pick<PhaseContext, 'repos' | 'recorders' | 'season'>): Promise<void> {
    for (const round of rounds) {
      await recorders.endgameRoundTable.record(repos, {
        seasonId: season.id,
        endgameVotes: round.endgameVotes,
        banishedPlayerId: round.banishedId,
        votes: round.votes,
        chests: round.chests,
      });
    }
  }
}

/** Torre: assassinato ou recrutamento (ou, na noite do cemitério, o jantar do veneno). Um convite ao jogador deixa a noite em suspenso até a resposta. */
export class TraitorsMeetingSimulation implements PhaseSimulation {
  readonly phase = GamePhase.TRAITORS_MEETING;
  async run(ctx: PhaseContext): Promise<void> {
    const { engine, recorders, repos, season, day, state, flags, offer, decision, mode } = ctx;
    let meeting: MeetingDecision;
    const traitorsLeft = state.players.filter((p) => p.isActive() && p.isTraitor()).length;
    if (!offer && isDinnerNight(flags, day.number, activeSim(state).length, traitorsLeft)) {
      const answers = sceneAnswers(ctx, this.phase);
      const { pending } = engine.dinner(answers);
      if (pending) {
        pauseScene(flags, engine, day.number, this.phase, answers, pending);
        return;
      }
      delete flags.pendingMission;
      meeting = { murderTargetId: null, recruitment: null, plainSight: false };
    } else if (offer) {
      meeting = mode.answerOffer(engine, offer, decision);
      delete flags.pendingOffer;
    } else {
      // O jantar do Vidente acontece antes da torre (a resposta é sempre verdadeira).
      engine.seerDinner(mode.seerGuest(flags, day, decision));
      const originals = state.players.filter((p) => p.isOriginalTraitor).length;
      const towerChoice = await mode.towerChoice(repos, season, day, decision);
      meeting = engine.traitorsMeeting(await this.recruitmentContext(repos, season, day, originals), towerChoice);
    }
    if (meeting.awaitingHuman) {
      // A noite só termina quando o usuário responder ao convite.
      flags.pendingOffer = meeting.awaitingHuman;
    } else if (activeSim(state).some((p) => state.players.find((x) => x.id === p.id)?.isTraitor())) {
      await recorders.traitorsMeeting.record(repos, {
        seasonId: season.id,
        murderTargetId: meeting.murderTargetId,
        recruitment: meeting.recruitment,
        plainSight: meeting.plainSight,
      });
    }
  }

  private async recruitmentContext(repos: Repositories, season: Season, today: Day, originalTraitors: number): Promise<RecruitmentContext> {
    const context: RecruitmentContext = { originalTraitors, recruitmentsSoFar: 0, declinedIds: [], recruitedLastNight: false };
    for (const day of await repos.days.findBySeason(season.id)) {
      const recruitments = (await repos.traitorMeetings.findByDay(day.id))?.recruitments ?? [];
      context.recruitmentsSoFar += recruitments.length;
      context.declinedIds.push(...recruitments.filter((r) => r.outcome === RecruitmentOutcome.DECLINED).map((r) => r.targetId));
      if (day.number === today.number - 1 && recruitments.length > 0) context.recruitedLastNight = true;
    }
    return context;
  }
}

/** Registro das estratégias: uma por momento do dia. */
export const PHASE_SIMULATIONS: ReadonlyMap<GamePhase, PhaseSimulation> = new Map(
  [
    new ArrivalSimulation(),
    new TraitorSelectionSimulation(),
    new BreakfastSimulation(),
    new MissionSimulation(),
    new RoundTableSimulation(),
    new EndgameSimulation(),
    new TraitorsMeetingSimulation(),
  ].map((s) => [s.phase, s]),
);
