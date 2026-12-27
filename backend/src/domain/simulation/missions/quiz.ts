import { shuffle } from '../random';
import { SimPlayer, Traits } from '../traits';
import { MissionContext } from './MissionContext';
import { top } from './helpers';

/**
 * As perguntas "sobre vocês mesmos" da 2ª temporada (espantalhos e funeral). Nada é inventado: a resposta sai do que
 * aconteceu no jogo (o jantar, a última votação) ou do que o castelo sente de verdade.
 */
export interface CastQuestion {
  /** Enunciado com {user}, {user1}... na ordem de `about`. */
  text: string;
  about: SimPlayer[];
  options: SimPlayer[];
  answer: SimPlayer;
}

const OPTIONS = 4;

/** "Quem do castelo é o mais...": o que qualquer um percebe convivendo (nada que entregue um Traidor). */
const REPUTATIONS: readonly [text: string, trait: keyof Traits][] = [
  ['Quem do grupo perde a paciência mais rápido?', 'volatility'],
  ['Quem do grupo mais convence os outros quando fala?', 'influence'],
  ['Quem do grupo desconfia até da própria sombra?', 'paranoia'],
  ['Quem do grupo puxa conversa com todo mundo?', 'sociability'],
  ['Quem do grupo tem mais jeito para as provas?', 'skill'],
  ['Quem do grupo guarda rancor por mais tempo?', 'grudge'],
  ['Quem do grupo compra briga primeiro?', 'aggression'],
];

/** Perguntas em ordem sorteada, sem repetir. */
export function castQuestions(ctx: MissionContext): CastQuestion[] {
  const { players, facts, rng } = ctx;
  if (players.length < 2) return [];
  const byId = new Map([...facts.everyone, ...players].map((p) => [p.id, p]));
  const questions: CastQuestion[] = [];
  const add = (text: string, about: SimPlayer[], answer: SimPlayer | undefined) => {
    if (!answer) return;
    const wrong = shuffle(rng, players.filter((p) => p !== answer && !about.includes(p))).slice(0, OPTIONS - 1);
    questions.push({ text, about, answer, options: shuffle(rng, [answer, ...wrong]) });
  };

  for (const gift of facts.dinner?.gifts ?? []) {
    const to = byId.get(gift.toId);
    // Duas pessoas podem ter oferecido a mesma coisa a alguém: aí a pergunta não teria uma resposta só.
    const same = facts.dinner!.gifts.filter((g) => g.toId === gift.toId && g.item === gift.item);
    if (to && same.length === 1) add(`No jantar de ontem, {user} aceitou ${gift.item}. Quem ofereceu?`, [to], byId.get(gift.fromId));
  }
  for (const vote of facts.lastVotes) {
    const voter = players.find((p) => p.id === vote.voterId);
    if (voter) add('Na última mesa redonda, em quem {user} votou primeiro?', [voter], byId.get(vote.targetId));
  }
  for (const [text, trait] of REPUTATIONS) add(text, [], top(players, (p) => p.traits[trait], 1)[0]);
  add('Quem é a pessoa mais querida do castelo?', [], top(players, (p) => ctx.popularity(p), 1)[0]);

  // As do jantar primeiro (são as pistas do funeral); o resto, misturado. Uma por assunto: nada de seis sobre votos.
  const dinner = shuffle(rng, questions.filter((q) => q.text.startsWith('No jantar'))).slice(0, 2);
  const votes = shuffle(rng, questions.filter((q) => q.text.startsWith('Na última'))).slice(0, 3);
  const rest = questions.filter((q) => !q.about.length);
  return [...dinner, ...shuffle(rng, [...votes, ...rest])];
}

/** Alguém responde a uma pergunta (o jogador escolhe; os outros, pela esperteza). Devolve se acertou. */
export function answerQuestion(ctx: MissionContext, who: SimPlayer, question: CastQuestion, id: string, intro: string): boolean {
  if (!ctx.isHuman(who)) return ctx.attempt(who, 62 - who.traits.insight * 0.25);
  const guess = ctx.askPerson({ id, prompt: `${intro} ${question.text}`, playerIds: question.about.map((p) => p.id) }, question.options);
  return guess === question.answer;
}
