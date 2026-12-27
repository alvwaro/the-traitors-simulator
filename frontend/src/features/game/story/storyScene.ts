import type { EndgameChoice, PlayerRole } from '../../../domain/enums';
import type { MissionRecord, Player, RoundTableRecord } from '../../../domain/models';
import type { Conversation } from '../../../domain/phrases';
import { lastRound, type VoteLike } from '../../../domain/votes';
import type { VoteDraft } from '../../../services/api/PhaseService';
import type { GameContextValue } from '../context/GameContext';
import { specialLabel } from '../../../domain/special';
import { seasonTrail, type TrailStep } from './trail';

/**
 * Mesa Final: o que cada um escolheu na rodada (id → encerrar ou banir de novo). A arte não mostra as escolhas;
 * elas só dizem que uma rodada nova começou (e a arte deixa de mostrar a rodada passada).
 */
export type EndgameChoices = Readonly<Record<string, EndgameChoice>>;

/** O que a arte do Instagram mostra em cada momento do jogo. */
export type StoryScene =
  | { kind: 'wall'; players: Player[]; headline?: string; tone?: 'bad' | 'good' }
  | { kind: 'conversations'; conversations: Conversation[] }
  | { kind: 'elimination'; player: Player; status: 'BANISHED' | 'MURDERED'; headline: string; role?: PlayerRole; detail?: string }
  /**
   * Banido na mesa: foto, o anúncio num cartão e os votos recebidos (na última rodada) numa caixa.
   * Sem `role`, saiu sem revelar o papel. `final`: na Mesa Final.
   */
  | { kind: 'banishment'; player: Player; role?: PlayerRole; votes: number; final?: boolean }
  /** `hidden`: quantos escudos escondidos entram como "?" (sem foto e sem nome). */
  | { kind: 'mission'; name: string; prize: number; shielded: Player[]; hidden?: number }
  | { kind: 'winners'; players: Player[]; headline: string }
  | { kind: 'shields'; players: Player[]; hidden?: number }
  /** Conclave na torre: um encapuzado no lugar dos Traidores, sem revelar ninguém. */
  | { kind: 'tower' }
  /** Conclave encerrado sem morte (ninguém escolhido ou alvo salvo pelo escudo): a moldura com uma interrogação. */
  | { kind: 'noMurder'; detail?: string }
  /**
   * Jogadores em volta da mesa; `votes` = votos recebidos por id e `ballots` = quem votou em quem
   * (vira uma seta na arte), sempre da rodada mais recente.
   */
  | { kind: 'roundTable'; players: Player[]; votes: Record<string, number>; ballots: { voterId: string; targetId: string }[] }
  /**
   * Baús do Acaso, na ordem das cores. Fechados (sem nenhuma pista do conteúdo): cada baú com a foto de quem
   * ficou com ele e, embaixo, os empatados que ainda vão escolher (`waiting`). Abertos: os escudos,
   * o baú vazio e o banido em destaque.
   */
  | { kind: 'chests'; chests: StoryChest[]; opened: boolean; waiting: Player[] }
  /** Ordem cronológica da temporada: quem começou como Traidor(a), cada dia (quem saiu e como) e o final. */
  | { kind: 'trail'; steps: TrailStep[] };

/** Um baú e quem ficou com ele (`empty` só existe depois da abertura). */
export interface StoryChest {
  /** Null = ninguém escolheu este baú ainda. */
  player: Player | null;
  /** Número do baú: a cor, na ordem cinza-azulado, vinho, dourado... */
  chest: number;
  empty?: boolean;
}

/** Os Baús do Acaso no painel do desempate, antes de abrir. */
export interface ChestsDraft {
  /** Os empatados, na ordem da mesa. */
  tiedIds: readonly string[];
  /** owners[i] = quem ficou com o baú i ('' = ninguém ainda). */
  owners: readonly string[];
}

/** Antes da abertura ninguém aparece eliminado (nem com o X de outro dia). */
const seated = (p: Player): Player => ({ ...p, status: 'ACTIVE', eliminatedDayId: null });

/** Baús fechados: quem já ficou com cada baú e, embaixo, quem ainda vai escolher. */
export function chestsDraftScene(tied: readonly Player[], owners: readonly string[]): StoryScene {
  const byId = new Map(tied.map((p) => [p.id, p]));
  return {
    kind: 'chests',
    opened: false,
    chests: owners.map((id, chest) => {
      const owner = byId.get(id);
      return { chest, player: owner ? seated(owner) : null };
    }),
    waiting: tied.filter((p) => !owners.includes(p.id)).map(seated),
  };
}

/** Baús abertos (a mesa já registrada): os escudos, o baú vazio e o banido, dono do vazio, com o X. */
export function openedChestsScene(chests: readonly { chest: number; playerId: string; empty: boolean }[], playersById: ReadonlyMap<string, Player>): StoryScene {
  return {
    kind: 'chests',
    opened: true,
    waiting: [],
    chests: [...chests]
      .sort((a, b) => a.chest - b.chest)
      .flatMap((c): StoryChest[] => {
        const player = playersById.get(c.playerId);
        return player ? [{ chest: c.chest, empty: c.empty, player: { ...player, status: c.empty ? 'BANISHED' : 'ACTIVE' } }] : [];
      }),
  };
}

/**
 * A arte dos baús da rodada atual da mesa: os do painel do desempate (fechados) ou, sem nada marcado,
 * os da última mesa registrada, se foi decidida por eles (abertos). Null quando não há baús nesta rodada
 * (os de uma rodada anterior da Mesa Final não contam mais).
 */
export function chestsStoryScene(game: GameContextValue, draft: StoryDraft): StoryScene | null {
  if (draft.chests) {
    const tied = draft.chests.tiedIds.flatMap((id) => game.playersById.get(id) ?? []);
    return chestsDraftScene(tied, draft.chests.owners);
  }
  if (drafting(draft)) return null;
  const chests = latestTable(game)?.chests;
  return chests?.length ? openedChestsScene(chests, game.playersById) : null;
}

/** O que a tela mostra agora e ainda não foi registrado. */
export interface StoryDraft {
  conversations: Conversation[];
  shieldIds: string[];
  hiddenShieldIds: string[];
  votes: VoteDraft[];
  /** Mesa Final: as escolhas da rodada que está sendo marcada (só para saber que a rodada nova começou). */
  endgameChoices?: EndgameChoices;
  /** Baús do Acaso no painel do desempate (antes de abrir). */
  chests?: ChestsDraft | null;
}

/** Uma rodada sendo marcada no formulário da mesa: votos ou, na Mesa Final, as escolhas. */
function drafting(draft: StoryDraft): boolean {
  return draft.votes.length > 0 || Object.keys(draft.endgameChoices ?? {}).length > 0;
}

/** A mesa registrada mais recente da fase: a mesa redonda de hoje ou, na Mesa Final, a última rodada. */
function latestTable(game: GameContextValue): RoundTableRecord | undefined {
  const kind = game.state.phase === 'ENDGAME_ROUND_TABLE' ? 'ENDGAME' : 'REGULAR';
  return game.today?.roundTables.findLast((t) => t.kind === kind);
}

/**
 * Quem estava sentado numa mesa registrada (na ordem do elenco): quem ainda está no jogo, quem escolheu,
 * votou ou recebeu voto. Quem saiu banido(a) dela aparece ainda sentado(a), como no momento da votação.
 */
function seatedAt(game: GameContextValue, table: RoundTableRecord): Player[] {
  const ids = new Set([
    ...game.state.activePlayers.map((p) => p.id),
    ...table.endgameVotes.map((v) => v.voterId),
    ...table.votes.flatMap((v) => [v.voterId, v.targetId]),
    ...(table.banishedPlayerId ? [table.banishedPlayerId] : []),
  ]);
  return game.history.players.filter((p) => ids.has(p.id)).map((p) => (p.id === table.banishedPlayerId ? seated(p) : p));
}

/** Uma rodada da mesa: quem estava sentado e os votos. */
interface TableRound {
  players: Player[];
  votes: readonly VoteLike[];
}

/**
 * A rodada da mesa que as artes mostram: a que está sendo marcada no formulário (na Mesa Final, desde
 * as escolhas) ou, sem nada marcado, a última registrada (na Mesa Final, a última rodada: nunca uma
 * anterior a ela). Null antes de qualquer rodada.
 */
function currentRound(game: GameContextValue, draft: StoryDraft): TableRound | null {
  if (drafting(draft)) return { players: game.state.activePlayers, votes: draft.votes };
  const table = latestTable(game);
  return table ? { players: seatedAt(game, table), votes: table.votes } : null;
}

/** Escudos que a arte mostra: quem aparece com foto e quantos ficam como "?". */
export interface ShieldedFaces {
  players: Player[];
  hidden: number;
}

/**
 * Escudos de um conjunto de missões (mais os escolhidos no formulário, ainda não registrados).
 * Escudo escondido vira "?"; missão com escudo misterioso (simulação) vira um único "?",
 * porque nem a quantidade de escudos é revelada.
 */
function shieldFaces(game: GameContextValue, missions: readonly MissionRecord[], draftIds: readonly string[] = [], draftHidden: readonly string[] = []): ShieldedFaces {
  const shown = new Set<string>();
  const hiddenIds = new Set<string>();
  let mysteryMissions = 0;
  for (const m of missions) {
    if (m.shieldsHidden) mysteryMissions++;
    else for (const r of m.rewards) (r.hidden ? hiddenIds : shown).add(r.playerId);
  }
  const draftHiddenSet = new Set(draftHidden);
  for (const id of draftIds) (draftHiddenSet.has(id) ? hiddenIds : shown).add(id);
  // quem já aparece com foto em outra missão não precisa de "?"
  const hidden = [...hiddenIds].filter((id) => !shown.has(id)).length + mysteryMissions;
  return { players: [...shown].flatMap((id) => game.playersById.get(id) ?? []), hidden };
}

/** Escudos do dia: os já registrados nas missões de hoje mais os escolhidos no formulário. */
export function shieldedToday(game: GameContextValue, draftIds: string[], draftHidden: string[] = []): ShieldedFaces {
  return shieldFaces(game, game.today?.missions ?? [], draftIds, draftHidden);
}

export function shieldScene(game: GameContextValue, draftIds: string[], draftHidden: string[] = []): StoryScene {
  return { kind: 'shields', ...shieldedToday(game, draftIds, draftHidden) };
}

function roundTableScene({ players, votes }: TableRound): StoryScene {
  // numa revotação, a arte mostra só a rodada atual
  const round = lastRound(votes);
  const ballots = votes.filter((v) => v.round === round).map(({ voterId, targetId }) => ({ voterId, targetId }));
  const counts: Record<string, number> = {};
  for (const v of ballots) counts[v.targetId] = (counts[v.targetId] ?? 0) + 1;
  return { kind: 'roundTable', players, votes: counts, ballots };
}

/**
 * "Estilizar votos": os votos da rodada atual da mesa, todos sentados em volta dela. Sem nada marcado,
 * a última rodada registrada (quem saiu nela aparece ainda sentado). Null se a rodada atual ainda não tem
 * votos (na Mesa Final, enquanto só as escolhas estão marcadas, ou numa rodada unânime).
 */
export function votesScene(game: GameContextValue, draft: StoryDraft): StoryScene | null {
  const round = currentRound(game, draft);
  return round && round.votes.length > 0 ? roundTableScene(round) : null;
}

/** O banido de uma mesa registrada: o anúncio, o papel (se foi revelado) e os votos que recebeu na última rodada. */
function banishmentScene(table: RoundTableRecord, banished: Player): StoryScene {
  const round = lastRound(table.votes);
  return {
    kind: 'banishment',
    player: banished,
    // Banido(a) sem revelação: a arte não entrega o papel.
    role: banished.roleHidden ? undefined : table.revealedRole ?? banished.role,
    votes: table.votes.filter((v) => v.round === round && v.targetId === banished.id).length,
    ...(table.kind === 'ENDGAME' && { final: true }),
  };
}

/** Elenco completo com os mortos e banidos atualizados (serve para qualquer dia). */
export function castScene(game: GameContextValue): StoryScene {
  return { kind: 'wall', players: game.history.players };
}

/** "Estilizar ordem cronológica" (no fim da temporada): a trilha inteira, do início ao final. */
export function trailScene(game: GameContextValue): StoryScene {
  return { kind: 'trail', steps: seasonTrail(game.history) };
}

/**
 * Escolhe a cena da fase atual. Havendo conversas na tela, a arte mostra só as conversas;
 * senão mostra o resultado da fase ou, sem resultado ainda, a parede de retratos.
 */
export function storyScene(game: GameContextValue, draft: StoryDraft): StoryScene {
  const { conversations } = draft;
  const { state, history, today, yesterday, playersById } = game;
  const wall: StoryScene = { kind: 'wall', players: history.players };
  if (conversations.length > 0) return { kind: 'conversations', conversations };
  // Sem banido nem vítima: a arte do jantar e a do Círculo de Fogo é o elenco.
  if (state.special) return { ...wall, headline: specialLabel[state.special], tone: 'bad' };

  switch (state.phase) {
    case 'BREAKFAST': {
      const murder = yesterday?.traitorsMeeting?.murder;
      const target = murder && playersById.get(murder.targetId);
      if (!target) return { ...wall, headline: 'Ninguém foi assassinado esta noite', tone: 'good' };
      return murder.outcome === 'SUCCESS'
        ? { ...wall, headline: `${target.name} não apareceu no café da manhã`, tone: 'bad' }
        : { ...wall, headline: `${target.name} foi salvo(a) pelo escudo`, tone: 'good' };
    }

    case 'MISSION': {
      const mission = today?.missions.at(-1);
      if (!mission) return wall;
      const { players, hidden } = shieldFaces(game, today!.missions);
      return {
        kind: 'mission',
        name: mission.name ?? 'Missão',
        prize: today!.missions.reduce((total, m) => total + m.prizeEarned, 0),
        shielded: players,
        hidden,
      };
    }

    case 'ROUND_TABLE':
    case 'ENDGAME_ROUND_TABLE': {
      // A rodada atual (nunca uma anterior a ela): em andamento, todos em volta da mesa com os votos marcados;
      // registrada, o banido ou, na Mesa Final unânime (ninguém saiu), quem ficou à mesa.
      const round = currentRound(game, draft);
      if (!round) return roundTableScene({ players: state.activePlayers, votes: [] });
      const table = drafting(draft) ? undefined : latestTable(game);
      const banished = table?.banishedPlayerId ? playersById.get(table.banishedPlayerId) : undefined;
      return table && banished ? banishmentScene(table, banished) : roundTableScene(round);
    }

    case 'TRAITORS_MEETING': {
      // Reunião ainda não registrada: o conclave está acontecendo.
      const meeting = today?.traitorsMeeting;
      if (!meeting) return { kind: 'tower' };
      const { murder } = meeting;
      if (murder?.outcome === 'SUCCESS') {
        const victim = playersById.get(murder.targetId);
        if (!victim) return wall;
        return { kind: 'elimination', player: victim, status: 'MURDERED', headline: `${victim.name} foi assassinado(a)`, detail: `Pela ordem dos Traidores, ${victim.name} foi assassinado(a).` };
      }
      // Ninguém morreu. Com escudo, a arte avisa, mas não revela quem era o alvo.
      return murder ? { kind: 'noMurder', detail: 'O alvo dos Traidores estava protegido por um escudo.' } : { kind: 'noMurder' };
    }

    case 'FINALE': {
      const winners = state.winners.flatMap((w) => playersById.get(w.playerId) ?? []);
      if (winners.length === 0) return { kind: 'wall', players: state.activePlayers };
      const traitorsWon = winners.some((p) => p.role === 'TRAITOR');
      return { kind: 'winners', players: winners, headline: traitorsWon ? 'Os Traidores venceram' : 'Os Fiéis venceram' };
    }

    default:
      return wall;
  }
}
