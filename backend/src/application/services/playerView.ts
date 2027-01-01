import { rivalryPlaysLeft } from '@traitors/shared';
import { Day, endgameRounds, isEndgameDecided, MissionProps, MissionRewardProps, Player, PlayerProps, Season, SimulationEventProps, TraitorMeetingProps } from '../../domain/entities';
import { GamePhase, MurderOutcome, PlayerRole, PlayerStatus, SimulationEventKind } from '../../domain/enums';
import {
  actionsFor,
  AllianceBook,
  HumanOffer,
  isCoffinNight,
  isFinalTableRound,
  isTraitor,
  murdersOver,
  pausedAt,
  peopleIn,
  placeInRooms,
  REASON_TEXT,
  RelationshipMatrix,
  rivalryOf,
  rivalryWaiting,
  seerDinnerTonight,
  seerNewsToday,
  SimulationFlags,
  SimPlayer,
  specialMoment,
  traitorPreference,
  voiceIn,
} from '../../domain/simulation';
import { activeSim, loadSimulationState } from './simulation';
import { PlayerNeed, PlayerView, RoomChoice, TowerIntent } from '../dtos/GameDTOs';
import { continueOf, daySteps, followingOf, isScene, isTalk, momentKey, momentLabel, momentSince, nextOf, ROOM_MOMENTS, talkMoment } from './moments';
import { Repositories } from '../ports/IUnitOfWork';

/** Acontecimentos que só os traidores (ou quem está envolvido) veem. */
const SECRET_KINDS: string[] = [SimulationEventKind.SECRET, SimulationEventKind.RECRUITMENT];

/**
 * Quem está olhando a temporada. No modo Jogador, enquanto o usuário está no jogo,
 * ele só vê o que um participante veria: fiel não sabe quem é traidor nem o que acontece na torre.
 * Eliminado(a) ou com a temporada encerrada, vira espectador e vê tudo.
 */
export interface Viewer {
  /** Temporada simulada (automática ou modo Jogador): na manual, quem registra decide o que aparece. */
  simulated: boolean;
  human: Player | null;
  /** Esconder o que o participante não poderia saber. */
  hide: boolean;
  humanIsTraitor: boolean;
  /** Dia cuja noite ainda não foi revelada (o fiel só descobre a vítima no café da manhã). */
  tonightDayId: string | null;
  /** Banidos na reta final: a mesa não soube o papel (até o fim do jogo). */
  hiddenRoles: string[];
  /** Mortes que o castelo viu acontecer (o funeral que errou): não esperam o café para aparecer. */
  publicDeaths: string[];
}

export function viewerOf(season: Season, players: readonly Player[], currentDayId: string | null = null): Viewer {
  const human = season.isPlayerMode() ? players.find((p) => p.isHuman) ?? null : null;
  const { dinner } = season.simState as SimulationFlags;
  return {
    simulated: season.isAutomatic(),
    human,
    hide: !!human && human.isActive() && !season.isFinished(),
    humanIsTraitor: !!human?.isTraitor(),
    tonightDayId: season.currentPhase === GamePhase.TRAITORS_MEETING ? currentDayId : null,
    hiddenRoles: season.isFinished() ? [] : ((season.simState as SimulationFlags).hiddenRoles ?? []),
    publicDeaths: dinner?.saved === false ? [dinner.victimId] : [],
  };
}

/** Papel escondido: todo mundo parece fiel, menos quem já foi revelado (ou os parceiros, para o traidor). */
export function maskPlayer(p: PlayerProps, viewer: Viewer): PlayerProps {
  // Banido(a) sem revelação: quem assiste sabe o papel, mas a tela avisa que a mesa não soube.
  if (viewer.hiddenRoles.includes(p.id)) {
    const partner = viewer.humanIsTraitor && p.role === PlayerRole.TRAITOR;
    if (!viewer.hide || !viewer.human || p.id === viewer.human.id || partner) return { ...p, roleHidden: true };
    return { ...p, role: PlayerRole.FAITHFUL, isOriginalTraitor: false, roleHidden: true, roleUnknown: true };
  }
  if (!viewer.hide || !viewer.human || p.id === viewer.human.id) return p;
  if (viewer.humanIsTraitor && p.role === PlayerRole.TRAITOR) return p;
  // Morto(a) esta noite: para o fiel, ainda está no castelo até o café da manhã.
  if (!viewer.humanIsTraitor && p.status === PlayerStatus.MURDERED && p.eliminatedDayId === viewer.tonightDayId && !viewer.publicDeaths.includes(p.id)) {
    return { ...p, status: PlayerStatus.ACTIVE, eliminatedDayId: null, role: PlayerRole.FAITHFUL, isOriginalTraitor: false };
  }
  // Banido revela o papel na mesa; assassinado é sempre fiel.
  if (p.status === PlayerStatus.BANISHED || p.status === PlayerStatus.MURDERED) return p;
  return { ...p, role: PlayerRole.FAITHFUL, isOriginalTraitor: false };
}

/**
 * O que o participante vê da narrativa:
 *  - conversas particulares (cochichos, alianças fechadas num canto) só quando está nelas;
 *    mesa redonda e missão são à vista de todos, menos o escudo guardado em segredo (nem um Traidor vê o dos outros);
 *  - as próprias conversas, sempre (com os cômodos, a noite no castelo é na mesma fase da torre);
 *  - sendo fiel, da torre só o convite dos traidores dirigido a ele (carta ou ultimato);
 *  - segredos (escudo que ele pegou, poder do Vidente, recrutamento...) só quando ele é o protagonista,
 *    isto é, o primeiro nome da frase; ser citado numa conversa dos traidores não conta.
 */
export function visibleEvents(events: readonly SimulationEventProps[], viewer: Viewer): SimulationEventProps[] {
  if (!viewer.hide || !viewer.human) return [...events];
  const me = viewer.human.id;
  const protagonist = (e: SimulationEventProps) => e.playerIds[0] === me;
  return events.filter((e) => {
    if (e.isPrivate && !e.playerIds.includes(me)) return false;
    if (viewer.humanIsTraitor || isTalk(e) || e.kind === SimulationEventKind.MOMENT) return true;
    // O jantar do veneno é à vista de todos (o que é segredo nele tem outro tipo), e quem apresenta fala para quem está ali.
    if (e.kind === SimulationEventKind.DINNER || e.kind === SimulationEventKind.HOST) return true;
    // Da noite, o fiel vê o convite dirigido a ele e o jantar do Vidente de que participou.
    if (e.phase === GamePhase.TRAITORS_MEETING) return (e.kind === SimulationEventKind.RECRUITMENT && protagonist(e)) || (!!e.isPrivate && e.kind !== SimulationEventKind.SECRET);
    if (SECRET_KINDS.includes(e.kind)) return protagonist(e);
    return true;
  });
}

/**
 * Os escudos de uma missão. Na temporada manual, como foram registrados. Na simulação, quem assiste vê até os
 * guardados em segredo, e o jogador, só os que todo mundo viu e o dele. Quando há escudos, mas nenhum que dê para
 * saber de quem é, a missão fica com o escudo misterioso (não diz nem quantos são).
 */
export function visibleMission(mission: MissionProps, viewer: Viewer): MissionProps {
  if (!viewer.simulated) return mission;
  const knows = (r: MissionRewardProps) => !viewer.hide || !r.hidden || r.playerId === viewer.human?.id;
  const rewards = mission.shieldsHidden ? [] : mission.rewards.filter(knows).map((r) => ({ ...r, hidden: false }));
  return { ...mission, rewards, shieldsHidden: rewards.length === 0 && mission.rewards.length > 0 };
}

/** O que é só conversa entre os outros: as falas da biblioteca de frases e o bate-boca de um embate. */
const PHRASE_KINDS: readonly SimulationEventKind[] = [SimulationEventKind.DIALOGUE, SimulationEventKind.CLASH];

/**
 * Falas desligadas (foco nas eliminações): somem as conversas dos outros, menos as que envolvem o jogador humano
 * (quem o acusa, quem fala com ele). As conversas dele, convites e aproximações continuam, e os dois nomes de um
 * embate também: é neles que os votos vão cair.
 */
export function withoutPhrases(events: readonly SimulationEventProps[], humanId: string | undefined): SimulationEventProps[] {
  return events.filter((e) => !PHRASE_KINDS.includes(e.kind) || (!!humanId && e.playerIds.includes(humanId)));
}

/**
 * Reunião dos traidores vista por um fiel: a de hoje ainda é segredo; das anteriores só se sabe
 * quem morreu (o alvo salvo pelo escudo nunca é anunciado) e os convites feitos a ele mesmo.
 */
export function visibleMeeting(meeting: TraitorMeetingProps | null, isTonight: boolean, viewer: Viewer): TraitorMeetingProps | null {
  if (!meeting || !viewer.hide || viewer.humanIsTraitor || !viewer.human) return meeting;
  if (isTonight) return null;
  const me = viewer.human.id;
  return {
    ...meeting,
    murder: meeting.murder?.outcome === MurderOutcome.SUCCESS ? meeting.murder : null,
    recruitments: meeting.recruitments.filter((r) => r.targetId === me),
    notes: null,
  };
}

/** Convite dos traidores esperando resposta do jogador (fica guardado na temporada). */
export function pendingOffer(season: Season, dayNumber: number | null): HumanOffer | null {
  const offer = (season.simState as SimulationFlags).pendingOffer;
  return offer && offer.day === dayNumber ? offer : null;
}

/** Situação do jogador humano para a tela: conversas restantes, o que precisa decidir, convites... */
export async function buildPlayerView(repos: Repositories, season: Season, players: readonly Player[], day: Day | null): Promise<PlayerView | null> {
  const viewer = viewerOf(season, players);
  const human = viewer.human;
  if (!human) return null;

  const phase = season.currentPhase;
  const active = players.filter((p) => p.isActive());
  const events = day && phase ? (await repos.simulationEvents.findByDay(day.id)).filter((e) => e.phase === phase).map((e) => e.toJSON()) : [];
  const offer = pendingOffer(season, season.currentDay);
  const playing = human.isActive() && season.isInProgress() && !!day && !!phase;
  const traitors = active.filter((p) => p.isTraitor());
  const faithful = active.filter((p) => !p.isTraitor());
  const flags = season.simState as SimulationFlags;
  const today = season.currentDay ?? 0;
  const activeIds = active.map((p) => p.id);
  // Rivalidade Mortal: a mesa já começou, mas os votos ainda esperam o jogador.
  const waitingTable = phase === GamePhase.ROUND_TABLE && !!rivalryWaiting(flags, today);
  const simulated = !waitingTable && events.some(isScene);
  const clash = playing && waitingTable ? rivalryOf(flags, today, activeIds) : undefined;
  // O dia se divide em momentos (ver moments.ts); a chegada, a mesa e a noite têm duas partes.
  const stage = flags.human?.stage?.day === today && flags.human.stage.phase === phase ? flags.human.stage : undefined;
  const used = events.filter((e) => e.kind === SimulationEventKind.PLAYER).length - (stage?.offset ?? 0);

  let finalOpen = false;
  let finalStage: PlayerView['finalStage'] = null;
  if (playing && phase === GamePhase.ENDGAME_ROUND_TABLE) {
    const tables = await repos.roundTables.findByDay(day.id);
    finalOpen = !isEndgameDecided(tables, active.length);
    finalStage = isFinalTableRound(endgameRounds(tables).length + 1, active.length) ? 'TABLE' : 'FIRE';
  }

  // Cada momento do dia é uma tela (ver moments.ts): a torre só depois da noite no castelo,
  // a mesa só depois da tarde no castelo.
  const paused = pausedAt(flags, today, phase);
  const special = specialMoment(flags, today, phase, active.length, traitors.length);
  const key = momentKey(phase, simulated || !!paused, stage);
  // Na noite do jantar não há torre: nem conversa entre Traidores, nem vítima a escolher.
  const nightTime = playing && phase === GamePhase.TRAITORS_MEETING && !simulated && special !== 'DINNER';
  const night = nightTime && stage?.name === 'TOWER';
  const towerTalkSoon = nightTime && human.isTraitor() && traitors.length > 1;
  const towerTalk = towerTalkSoon && night;
  const talkTime = talkMoment(key, simulated, finalOpen);
  const talkWindow = playing && !offer && (talkTime || towerTalk);
  const left = Math.max(0, season.interactionLimit - used);

  const tie = flags.pendingRevote?.day === today ? flags.pendingRevote : undefined;
  const towerNeedSoon = nightTime && human.isTraitor() && faithful.length > 0 && !murdersOver(active.length) && flags.noMurderDay !== today;
  const seerSoon = nightTime && flags.seer?.seerId === human.id && seerDinnerTonight(flags, today);
  const towerNeed = towerNeedSoon && night;
  const seerPending = seerSoon && night;
  // O voto só vem na segunda parte (todos à mesa).
  const atTheTable = stage?.name === 'TABLE';
  const coffinNight = towerNeed && isCoffinNight(flags, today, active.length, !!season.dynamics.COFFINS);
  const missionPending = playing ? paused : undefined;
  const chests = playing && flags.pendingChests?.day === today ? flags.pendingChests : undefined;
  const pardon = playing && flags.pendingPardon?.day === today ? flags.pendingPardon : undefined;
  let need: PlayerNeed | null = null;
  if (playing) {
    if (offer) need = 'OFFER';
    else if (missionPending) need = 'MISSION';
    else if (chests) need = 'CHEST';
    else if (pardon) need = 'PARDON';
    else if (tie) need = 'REVOTE';
    else if (phase === GamePhase.BREAKFAST && !simulated && flags.seer?.seerId === human.id && seerNewsToday(flags, today)) need = 'SEER_ANNOUNCE';
    else if (phase === GamePhase.ROUND_TABLE && !simulated && atTheTable && special !== 'FIRE_CIRCLE') need = clash && rivalryPlaysLeft(clash.used) > 0 ? 'RIVALRY' : 'VOTE';
    else if (phase === GamePhase.ENDGAME_ROUND_TABLE && finalOpen && flags.pendingFire?.day === today) need = 'FIRE_VOTE';
    else if (phase === GamePhase.ENDGAME_ROUND_TABLE && finalOpen) need = finalStage === 'TABLE' ? 'VOTE' : 'FINAL_TABLE';
    else if (towerNeed) need = 'TOWER';
    else if (seerPending) need = 'SEER';
  }

  const dungeonToday = flags.dungeon?.day === today ? flags.dungeon.playerIds : [];
  const tonight = coffinNight || flags.dungeon?.day === today;
  const originals = players.filter((p) => p.isOriginalTraitor).length;
  const recruitedLastNight = day ? await hadRecruitment(repos, season, day.number - 1) : false;

  // Alianças do jogador (cada uma um grupo) e quem o(a) chamou neste momento.
  // A cópia de `alliances` não é gravada: aqui só se lê.
  const matrix = playing ? new RelationshipMatrix(await repos.relationships.findBySeason(season.id)) : null;
  const book = matrix ? new AllianceBook(matrix, { alliances: flags.alliances }, activeIds) : null;
  const alliances = book ? book.of(human.id).map((g) => ({ id: g.id, memberIds: g.memberIds.filter((id) => id !== human.id) })) : [];
  // Convite para votar junto: vale do fim da missão até a mesa de hoje (enquanto o jogador não fechou outro).
  const voteInviteOpen = (phase === GamePhase.MISSION || (phase === GamePhase.ROUND_TABLE && !simulated)) && flags.human?.votePledge?.day !== today;
  const invites: PlayerView['invites'] =
    book && matrix && !offer
      ? (flags.human?.invites ?? []).flatMap((i): PlayerView['invites'] => {
          if (i.day !== season.currentDay || !activeIds.includes(i.fromId)) return [];
          if (i.kind === 'VOTE') {
            return voteInviteOpen && i.targetId && activeIds.includes(i.targetId) ? [{ kind: 'VOTE', fromId: i.fromId, groupId: null, memberIds: [i.fromId], targetId: i.targetId }] : [];
          }
          if (i.phase !== phase) return [];
          const group = i.groupId ? book.get(i.groupId) : undefined;
          if (i.groupId ? !group || group.memberIds.includes(human.id) : matrix.isAllied(human.id, i.fromId)) return [];
          return [{ kind: 'ALLIANCE', fromId: i.fromId, groupId: i.groupId ?? null, memberIds: group ? group.memberIds : [i.fromId] }];
        })
      : [];

  // Cômodos: só nos momentos livres do dia (tarde do primeiro dia, manhã, tarde e noite no castelo).
  const roomsOpen = playing && !!season.dynamics.ROOMS && !!key && ROOM_MOMENTS.includes(key) && talkWindow && !towerTalk && !tie && !chests && !pardon && !missionPending;
  const steps = key && day ? daySteps(day.number, season.isEndgame() || phase === GamePhase.ENDGAME_ROUND_TABLE, human.isTraitor(), special) : [];
  return {
    moment:
      key && playing
        ? {
            key,
            label: momentLabel(key, human.isTraitor(), day?.number, special),
            next: offer ? null : nextOf(key, simulated, towerTalkSoon || towerNeedSoon || seerSoon, human.isTraitor(), special),
            continueLabel: continueOf(key, simulated, special),
            since: momentSince(key, stage, events),
            steps,
            following: followingOf(key, steps),
          }
        : null,
    chestPick: chests ? { total: chests.order.length, taken: chests.picks } : null,
    pardon: pardon ? { targetId: pardon.targetId } : null,
    rivalry: clash ? { ids: [...clash.ids], playsLeft: rivalryPlaysLeft(clash.used), used: [...clash.used], declaredId: clash.declaredId ?? null } : null,
    holdsPardon: playing && flags.pardon?.day === today && flags.pardon.holderId === human.id && !flags.pardon.resolved,
    rooms: roomsOpen ? await roomsView(repos, season, human.id, day, phase) : null,
    tiedIds: tie ? tie.tiedIds.filter((id) => id !== human.id) : [],
    finalStage,
    seerPending,
    seer: seerKnowledge(flags, human.id),
    coffinNight,
    invites,
    alliances,
    allyIds: book ? book.allies(human.id) : [],
    towerIntents: towerTalk || need === 'TOWER' ? await towerIntents(repos, season, human.id, dungeonToday) : [],
    record: { hits: flags.human?.hits ?? 0, misses: flags.human?.misses ?? 0 },
    playerId: human.id,
    name: human.name,
    imageUrl: human.imageUrl,
    role: human.role,
    status: human.status,
    isActive: human.isActive(),
    spectator: !viewer.hide,
    interactionLimit: season.interactionLimit,
    interactionsLeft: left,
    // Durante o embate, só existe o embate: as conversas voltam quando o jogador já disse o que tinha a dizer.
    canTalk: talkWindow && left > 0 && !tie && !missionPending && !chests && !pardon && need !== 'RIVALRY',
    towerTalk,
    allowedActions: actionsFor(phase, towerTalk),
    need,
    mission: missionPending
      ? {
          ...missionPending.question,
          preview: visibleEvents(
            missionPending.preview.filter((e) => e.kind !== SimulationEventKind.MOMENT).map((e) => ({ ...e, phase }) as SimulationEventProps),
            viewer,
          ).map((e) => ({ kind: e.kind, tone: e.tone, text: e.text, playerIds: e.playerIds })),
        }
      : null,
    pendingOffer: offer ? { ultimatum: offer.ultimatum } : null,
    canRecruit: need === 'TOWER' && !tonight && !recruitedLastNight && (traitors.length < originals || traitors.length === 1) && faithful.length >= 2,
    canUltimatum: need === 'TOWER' && !tonight && !recruitedLastNight && traitors.length === 1 && active.length >= 4,
    fellowTraitorIds: human.isTraitor() ? traitors.filter((p) => p.id !== human.id).map((p) => p.id) : [],
    // Só os fiéis condenados que ainda estão no jogo (sem nenhum, a noite fica livre, como no motor).
    dungeonIds: human.isTraitor() && flags.dungeon?.day === today ? flags.dungeon.playerIds.filter((id) => faithful.some((f) => f.id === id)) : [],
  };
}

/**
 * Os cômodos deste momento: a distribuição guardada (depois que o jogador entrou num cômodo) ou, antes disso,
 * a mesma que o sorteio com semente vai dar quando ele entrar. Com as dicas, quantos estão em cada um e uma voz.
 */
async function roomsView(repos: Repositories, season: Season, humanId: string, day: Day, phase: GamePhase): Promise<NonNullable<PlayerView['rooms']>> {
  const state = await loadSimulationState(repos, season.id);
  const npcs = activeSim(state).filter((p) => p.id !== humanId);
  const placement = roomsNow(season, day.number, phase, npcs);
  const { moves = 0, hints = false } = season.dynamics.ROOMS ?? {};
  const memory = (season.simState as SimulationFlags).human?.room;
  const here = memory?.day === day.number && memory.phase === phase ? memory : undefined;
  const open: RoomChoice[] = placement.open.map((id) => ({
    id,
    count: hints ? peopleIn(placement, id).length : null,
    voiceId: hints ? voiceIn(placement, id, npcs) : null,
  }));
  return {
    open,
    currentId: here?.roomId ?? null,
    hereIds: here ? peopleIn(placement, here.roomId) : [],
    movesLeft: Math.max(0, moves - (here?.moves ?? 0)),
  };
}

/** A distribuição pelos cômodos deste momento: a guardada ou a do sorteio com semente (a mesma que será guardada). */
export function roomsNow(season: Season, day: number, phase: GamePhase, npcs: readonly SimPlayer[]) {
  const flags = season.simState as SimulationFlags;
  const saved = flags.rooms;
  if (saved?.day === day && saved.phase === phase) return saved;
  return placeInRooms(season.id, day, phase, npcs, flags.alliances ?? []);
}

/** O que o jogador, como Vidente, descobriu no jantar (e se já contou no café). */
function seerKnowledge(flags: SimulationFlags, humanId: string): PlayerView['seer'] {
  const seer = flags.seer;
  if (seer?.seerId !== humanId || !seer.guestId || !seer.guestRole) return null;
  return { guestId: seer.guestId, role: seer.guestRole, announced: !!seer.announced };
}

async function hadRecruitment(repos: Repositories, season: Season, dayNumber: number): Promise<boolean> {
  if (dayNumber < 1) return false;
  const day = await repos.days.findBySeasonAndNumber(season.id, dayNumber);
  const meeting = day ? await repos.traitorMeetings.findByDay(day.id) : null;
  return !!meeting && meeting.recruitments.length > 0;
}

/** Plano de cada parceiro na torre: o combinado com o jogador ou a vítima que ele mesmo escolheria. */
async function towerIntents(repos: Repositories, season: Season, humanId: string, dungeon: string[]): Promise<TowerIntent[]> {
  const state = await loadSimulationState(repos, season.id);
  const active = activeSim(state);
  const traitors = active.filter(isTraitor);
  const plan = (season.simState as SimulationFlags).human?.tower;
  const tonight = plan?.day === (season.currentDay ?? 0) ? plan : undefined;
  const intents: TowerIntent[] = [];
  for (const partner of traitors.filter((t) => t.id !== humanId)) {
    const pledged = tonight?.pledges[partner.id];
    if (pledged && active.some((p) => p.id === pledged)) {
      intents.push({ traitorId: partner.id, targetId: pledged, reason: 'combinou com você', pledged: true });
      continue;
    }
    const pref = traitorPreference(state.matrix, partner, traitors, active, tonight?.spares[partner.id] ?? [], dungeon);
    if (pref) intents.push({ traitorId: partner.id, targetId: pref.targetId, reason: REASON_TEXT[pref.reason], pledged: false });
  }
  return intents;
}
