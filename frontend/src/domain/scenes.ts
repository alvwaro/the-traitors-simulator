import { isTruthOpening } from '@traitors/shared';
import type { GamePhase } from './enums';
import type { SimulationEventRecord } from './models';

/** As cenas do jogo, com palco próprio: a chegada, a escolha dos Traidores, a entrada no café e a revelação no fogo. */
export type SceneKind = 'ARRIVAL' | 'SELECTION' | 'BREAKFAST' | 'REVEAL';

/** Que parte da história do momento é uma cena: da linha `from` até antes da `to`. */
export interface Scene {
  kind: SceneKind;
  from: number;
  to: number;
}

type Story = readonly SimulationEventRecord[];

/** A narração do café que abre a porta do salão e a que diz que ninguém mais vem (ver SimulationEngine.breakfast no backend). */
const DOOR_OPENS = /^O café da manhã é servido/;
const EVERYONE_IS_DOWN = /^Todos desceram/;
/** A notícia da noite: alguém não vem, ou todos desceram. */
export const isMorningNews = (e: SimulationEventRecord): boolean => e.kind === 'MURDER' || EVERYONE_IS_DOWN.test(e.text);

/** Quem esta linha do café põe à porta do salão (a angústia de quem espera tem tom; as chegadas, não). */
export const arrivalsIn = (e: SimulationEventRecord): string[] => (e.kind === 'NARRATION' && !e.tone && !isMorningNews(e) ? e.playerIds : []);

/** A notícia às vezes vem em duas linhas: o escudo que só um sabe ou o veneno do jantar. */
const AND_ALSO = /^(Só \{user\} sabe|No jantar de ontem)/;

/** As aberturas que quem apresenta conduz: do começo do momento até a última fala dela. */
const hosted =
  (kind: SceneKind) =>
  (story: Story): Scene | null => {
    const last = story.findLastIndex((e) => e.kind === 'HOST');
    return last < 0 ? null : { kind, from: 0, to: last + 1 };
  };

/** A entrada no café: da porta se abrindo até a notícia da noite, com o comentário de quem apresenta. Nos caixões não há café. */
function breakfast(story: Story): Scene | null {
  const from = story.findIndex((e) => e.kind === 'NARRATION' && DOOR_OPENS.test(e.text));
  const news = story.findIndex((e, i) => i > from && isMorningNews(e));
  if (from < 0 || news < 0) return null;
  let to = news + 1;
  if (AND_ALSO.test(story[to]?.text ?? '')) to++;
  if (story[to]?.kind === 'HOST') to++;
  return { kind: 'BREAKFAST', from, to };
}

/** A revelação final: do último fogo até o fim da história. */
function reveal(story: Story): Scene | null {
  const from = story.findIndex((e) => e.kind === 'NARRATION' && isTruthOpening(e.text));
  return from < 0 ? null : { kind: 'REVEAL', from, to: story.length };
}

const FINDERS: Partial<Record<GamePhase, (story: Story) => Scene | null>> = {
  ARRIVAL: hosted('ARRIVAL'),
  TRAITOR_SELECTION: hosted('SELECTION'),
  BREAKFAST: breakfast,
  ENDGAME_ROUND_TABLE: reveal,
  // Na temporada manual, é aqui que os papéis são revelados.
  FINALE: reveal,
};

/** A cena que a história de um momento tem, se tiver. */
export function sceneOf(story: Story, phase: GamePhase | null): Scene | null {
  return (phase && FINDERS[phase]?.(story)) ?? null;
}

/** As falas que abrem o momento: quem apresenta fala antes de qualquer outra coisa acontecer. */
export function introLength(story: Story): number {
  const first = story.findIndex((e) => e.kind !== 'HOST');
  return first < 0 ? story.length : first;
}
