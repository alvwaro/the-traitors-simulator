import { decideMurder } from '../decisions';
import { chance, clamp, shuffle } from '../random';
import { isTraitor, SimPlayer } from '../traits';
import { tokenList } from '../tokens';
import { DinnerGift, MissionContext, MissionDefinition } from './MissionContext';
import { answerQuestion, castQuestions } from './quiz';
import { top } from './helpers';

/**
 * A taça envenenada (EUA T2, episódios 3 e 4, "Murder in Plain Sight" e "The Funeral"). Na noite do cemitério não há
 * torre: há um jantar, e um Traidor precisa fazer alguém aceitar o veneno à vista de todos. Como todo mundo oferece
 * alguma coisa a alguém, qualquer gentileza pode ter sido a errada. De manhã todos descem; o castelo só sabe que
 * alguém foi envenenado. No funeral, um quiz tira inocentes da lista e a votação final decide: acertando, há antídoto
 * e dinheiro; errando, o caixão se fecha.
 */
export interface DinnerOutcome {
  victimId: string;
  poisonerId: string;
  /** O que cada um aceitou de quem (inclusive o veneno, sem marca nenhuma). */
  gifts: DinnerGift[];
}

const ITEMS = [
  'uma taça de vinho',
  'uma taça de champanhe',
  'uma dose de uísque',
  'um figo maduro',
  'uma pera em calda',
  'uma fatia de torta de amora',
  'um bombom da caixa',
  'um cálice de licor',
  'uma tigela de sopa quente',
  'um cacho de uvas',
  'uma maçã caramelada',
  'uma xícara de chá',
] as const;

/** Como alguém se aproxima do jogador com alguma coisa na mão ({user} oferece). */
const APPROACHES: readonly ((item: string) => string)[] = [
  (item) => `{user} puxa a cadeira ao seu lado e estende ${item}: "Você quase não comeu hoje. Aceita?"`,
  (item) => `{user} atravessa o salão inteiro só para oferecer ${item} a você: "Um brinde a quem ainda está aqui."`,
  (item) => `{user} divide a sobremesa, mas guarda ${item} para você: "Separei o melhor."`,
  (item) => `{user} coloca ${item} na sua frente sem dizer nada e fica esperando a sua reação.`,
  (item) => `{user} chega sorrindo demais: "Prova. ${item.charAt(0).toUpperCase()}${item.slice(1)}. Você vai me agradecer."`,
  (item) => `{user} troca de lugar para ficar perto de você e oferece ${item}: "Vamos esquecer a mesa redonda por uma noite."`,
];

/** Quantas pessoas vêm oferecer algo ao jogador, e quantas vezes um jogador Traidor pode ouvir "não". */
const VISITS = 3;
const POISON_TRIES = 3;

/** O jantar inteiro. `ctx.players` são todos no castelo; precisa haver ao menos um Traidor e um Fiel. */
export function hostDinner(ctx: MissionContext): DinnerOutcome {
  return new Dinner(ctx).serve();
}

class Dinner {
  private readonly gifts: DinnerGift[] = [];
  private readonly items: string[];
  private poisoned?: { victim: SimPlayer; poisoner: SimPlayer };

  constructor(private readonly ctx: MissionContext) {
    this.items = shuffle(ctx.rng, ITEMS);
  }

  serve(): DinnerOutcome {
    const { ctx } = this;
    ctx.say('Em vez do silêncio de sempre, um sino. O castelo inteiro é chamado para um jantar à luz de velas: carne assada, frutas, garrafas abertas. A torre está apagada esta noite.');
    ctx.secret(`Não há conclave. Os Traidores (${tokenList(ctx.traitors.length)}) receberam uma única dose de veneno: alguém precisa aceitá-la das mãos deles, à vista de todos.`, ctx.traitors);

    const human = ctx.human && ctx.players.includes(ctx.human) ? ctx.human : undefined;
    const small = Math.max(1, Math.round(ctx.players.length / 6));
    this.mingle(small);
    if (human && isTraitor(human)) {
      this.humanPoisons(human);
      this.visits(human, []);
    } else {
      const victim = this.wanted([]);
      const poisoner = this.poisonerFor(victim);
      if (human && victim === human) {
        // O veneno vem numa das três visitas: se o jogador escapar, o Traidor procura outra pessoa.
        this.visits(human, [poisoner]);
      } else {
        this.poison(poisoner, victim);
        if (human) this.visits(human, []);
      }
      if (!this.poisoned) {
        const other = this.wanted(human ? [human.id] : []);
        this.poison(this.poisonerFor(other), other);
      }
    }
    if (human && !isTraitor(human)) this.humanOffers(human);
    this.mingle(small);
    ctx.say('As velas vão se apagando. Cada um sobe para o quarto com um gosto diferente na boca.');
    return { victimId: this.poisoned!.victim.id, poisonerId: this.poisoned!.poisoner.id, gifts: this.gifts };
  }

  private nextItem(): string {
    return this.items.pop() ?? this.ctx.oneOf(ITEMS);
  }

  /** Quem os Traidores querem ver no caixão. */
  private wanted(exceptIds: readonly string[]): SimPlayer {
    const { ctx } = this;
    const faithful = ctx.players.filter((p) => !isTraitor(p));
    const allowed = faithful.filter((p) => !exceptIds.includes(p.id));
    const { targetId } = decideMurder(ctx.rng, ctx.matrix, ctx.traitors, ctx.players, 0, allowed.map((p) => p.id));
    return allowed.find((p) => p.id === targetId) ?? allowed[0] ?? faithful[0];
  }

  /** Vai o Traidor mais dissimulado entre aqueles em quem a vítima confia (nunca o jogador, que decide por si). */
  private poisonerFor(victim: SimPlayer): SimPlayer {
    const { ctx } = this;
    const npcs = ctx.traitors.filter((p) => !ctx.isHuman(p));
    return top(npcs.length ? npcs : ctx.traitors, (p) => p.traits.deception + ctx.matrix.get(victim.id, p.id).trust + ctx.rng() * 30, 1)[0];
  }

  /** Alguém aceitou: a cena é igual com veneno ou sem (a diferença, só quem assiste sabe). */
  private accept(from: SimPlayer, to: SimPlayer, item: string): void {
    this.gifts.push({ fromId: from.id, toId: to.id, item });
    this.ctx.matrix.adjust(to.id, from.id, { liking: 4, trust: 2 });
    this.ctx.matrix.adjust(from.id, to.id, { liking: 3, trust: 2 });
    this.ctx.say(`{user} ofereceu ${item} a {user1}, que aceitou.`, [from, to]);
  }

  private poison(from: SimPlayer, to: SimPlayer, item = this.nextItem()): void {
    this.accept(from, to, item);
    this.seal(from, to);
  }

  private seal(poisoner: SimPlayer, victim: SimPlayer): void {
    this.poisoned = { poisoner, victim };
    // O Traidor vem primeiro na frase: um segredo só aparece para quem o protagoniza, e a vítima não pode saber.
    this.ctx.secret('{user} não piscou: havia veneno ali, e {user1} engoliu tudo.', [poisoner, victim]);
  }

  /** Gentilezas entre os personagens: quase todas inocentes, todas suspeitas amanhã. */
  private mingle(count: number): void {
    const { ctx } = this;
    const npcs = ctx.players.filter((p) => !ctx.isHuman(p));
    for (const from of ctx.pick(count, (p) => p.traits.sociability + 10, npcs)) {
      const others = npcs.filter((p) => p !== from);
      if (!others.length) return;
      const to = ctx.pick(1, (p) => ctx.matrix.get(from.id, p.id).liking + 5, others)[0];
      const item = this.nextItem();
      if (chance(ctx.rng, this.willingness(to, from) + 0.2)) this.accept(from, to, item);
      else this.refuse(from, to, item);
    }
  }

  private refuse(from: SimPlayer, to: SimPlayer, item: string): void {
    this.ctx.matrix.adjust(from.id, to.id, { liking: -4, trust: -3 }, 0.6 + from.traits.volatility / 100);
    this.ctx.say(`{user} ofereceu ${item} a {user1}, que recusou com um sorriso sem graça.`, [from, to]);
  }

  /** Quanto alguém está disposto a aceitar algo das mãos de outra pessoa. */
  private willingness(to: SimPlayer, from: SimPlayer): number {
    const f = this.ctx.matrix.get(to.id, from.id);
    return clamp(0.25 + (f.trust + f.liking) / 220 - f.hatred / 250 - (to.traits.paranoia - 50) / 250, 0.1, 0.95);
  }

  /** Três personagens vêm oferecer algo ao jogador; `poisoners` estão entre eles, sem nenhuma marca. */
  private visits(human: SimPlayer, poisoners: readonly SimPlayer[]): void {
    const { ctx } = this;
    const others = ctx.players.filter((p) => p !== human && !poisoners.includes(p) && p.id !== this.poisoned?.victim.id);
    const friendly = ctx.pick(VISITS - poisoners.length, (p) => 15 + p.traits.sociability * 0.6 + ctx.matrix.get(p.id, human.id).liking, others);
    const approaches = shuffle(ctx.rng, APPROACHES);
    shuffle(ctx.rng, [...poisoners, ...friendly]).forEach((visitor, i) => this.visit(human, visitor, approaches[i % approaches.length], poisoners.includes(visitor)));
  }

  private visit(human: SimPlayer, visitor: SimPlayer, approach: (item: string) => string, deadly: boolean): void {
    const { ctx } = this;
    const item = this.nextItem();
    const answer = ctx.choose(
      'dinner-offer',
      approach(item),
      { accept: 'Aceitar', test: 'Pedir que prove primeiro', refuse: 'Recusar com educação' },
      [visitor],
    );
    if (answer === 'refuse') {
      this.refuse(visitor, human, item);
      return;
    }
    if (answer === 'test') {
      // O inocente pode se ofender; o Traidor frio finge que prova. Quem desiste não diz por quê.
      ctx.matrix.adjust(visitor.id, human.id, { trust: -4, liking: -2 });
      const goesOn = deadly ? chance(ctx.rng, 0.15 + visitor.traits.deception / 200) : chance(ctx.rng, 0.9 - visitor.traits.volatility / 250);
      if (!goesOn) {
        ctx.say(`{user} pediu que {user1} provasse primeiro. {user1} se levantou e levou ${item} embora.`, [human, visitor]);
        return;
      }
      ctx.say('{user} pediu que {user1} provasse primeiro. {user1} levou à boca, sorriu e devolveu.', [human, visitor]);
    }
    this.accept(visitor, human, item);
    if (deadly) this.seal(visitor, human);
  }

  /** O jogador também pode agradar alguém (e entrar na lista de suspeitos de amanhã). */
  private humanOffers(human: SimPlayer): void {
    const { ctx } = this;
    const item = this.nextItem();
    const others = ctx.players.filter((p) => p !== human);
    const answer = ctx.ask({
      id: 'dinner-give',
      prompt: `Um garçom deixa ${item} nas suas mãos. Oferece a alguém? É um gesto de amizade, mas todos estão vendo.`,
      playerIds: [],
      options: [{ id: 'nobody', label: 'Não oferecer a ninguém' }, ...others.map((p) => ({ id: p.id, label: '', playerId: p.id }))],
    });
    const to = others.find((p) => p.id === answer);
    if (!to) return;
    if (chance(ctx.rng, this.willingness(to, human) + 0.2)) this.accept(human, to, item);
    else this.refuse(human, to, item);
  }

  /** O jogador é Traidor: escolhe a vítima e o disfarce. Quem não confia nele pode recusar. */
  private humanPoisons(human: SimPlayer): void {
    const { ctx } = this;
    const partners = ctx.traitors.filter((p) => p !== human);
    const { proposals } = decideMurder(ctx.rng, ctx.matrix, partners, ctx.players);
    for (const { traitorId, targetId } of proposals) {
      const [partner, target] = [traitorId, targetId].map((id) => ctx.players.find((p) => p.id === id)!);
      ctx.secret('Entre um gole e outro, {user} cochicha: "Eu escolheria {user1}."', [partner, target]);
    }
    let pool = ctx.players.filter((p) => !isTraitor(p));
    for (let attempt = 1; ; attempt++) {
      const victim = ctx.askPerson(
        {
          id: 'dinner-victim',
          prompt: attempt === 1 ? 'O frasco está com você. Quem vai aceitar o veneno das suas mãos? Quem não confia em você pode recusar.' : 'O frasco continua cheio. Quem mais pode aceitar?',
          playerIds: [],
        },
        pool,
      );
      const choices = [this.nextItem(), this.nextItem(), this.nextItem()];
      const picked = ctx.ask({ id: 'dinner-disguise', prompt: 'Onde você esconde o veneno que vai oferecer a {user}?', playerIds: [victim.id], options: choices.map((c) => ({ id: c, label: `Em ${c}` })) });
      // Na última tentativa a pessoa aceita por educação: sem veneno servido não há noite.
      if (attempt >= POISON_TRIES || pool.length === 1 || chance(ctx.rng, this.willingness(victim, human) + 0.15)) {
        this.poison(human, victim, picked);
        return;
      }
      this.refuse(human, victim, picked);
      pool = pool.filter((p) => p !== victim);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// O funeral
// ---------------------------------------------------------------------------------------------

const QUESTIONS = 5;
/** Nunca sobram menos caixões que isto: a votação final precisa de dúvida. */
const COFFINS = 3;

export const funeral: MissionDefinition = {
  key: 'funeral',
  origin: 'EUA T2',
  name: 'O Funeral',
  description:
    'Um cortejo atrás da carruagem preta. Cada resposta certa sobre o próprio grupo tira inocentes da lista; quem sobra fica diante dos caixões abertos, e o castelo vota em quem está condenado(a). ' +
    'Se alguém foi envenenado no jantar, acertar rende o prêmio e o antídoto; errar fecha o caixão.',
  prizeAvailable: 20000,
  effects: [],
  play(ctx) {
    const { dinner } = ctx.facts;
    const poisoned = dinner && ctx.players.find((p) => p.id === dinner.victimId);
    return poisoned ? poisonFuneral(ctx, poisoned, this.prizeAvailable) : quietFuneral(ctx, this.prizeAvailable);
  },
};

/** O cortejo: cada pergunta certa inocenta alguns. Devolve quem ficou diante dos caixões. */
function procession(ctx: MissionContext, neverCleared: SimPlayer | undefined): SimPlayer[] {
  const batch = Math.max(1, Math.ceil((ctx.players.length - COFFINS) / QUESTIONS));
  let suspects = [...ctx.players];
  const questions = castQuestions(ctx).slice(0, QUESTIONS);
  // O jogador responde à primeira e à terceira; as outras, um personagem por vez.
  const npcs = shuffle(ctx.rng, ctx.players.filter((p) => !ctx.isHuman(p)));
  questions.forEach((question, i) => {
    const human = i === 0 || i === 2 ? ctx.players.find((p) => ctx.isHuman(p)) : undefined;
    const who = human ?? npcs[i % npcs.length];
    const right = answerQuestion(ctx, who, question, 'funeral-question', `Pergunta ${i + 1} de ${questions.length}, e o cortejo para à sua frente.`);
    if (!right) {
      ctx.say(`Pergunta ${i + 1}: {user} errou. O sino toca uma vez, e ninguém sai da lista.`, [who]);
      return;
    }
    const spare = Math.max(0, suspects.length - COFFINS);
    // Quem não aceitou nada no jantar sai primeiro: diante dos caixões ficam os casos difíceis.
    const innocent = shuffle(ctx.rng, suspects.filter((p) => p !== neverCleared));
    const cleared = top(innocent, (p) => (ctx.facts.dinner?.gifts.some((g) => g.toId === p.id) ? 0 : 1), Math.min(batch, spare));
    if (!cleared.length) {
      ctx.say(`Pergunta ${i + 1}: {user} acertou, mas a carruagem já está cheia.`, [who]);
      return;
    }
    suspects = suspects.filter((p) => !cleared.includes(p));
    ctx.say(
      `Pergunta ${i + 1}: {user} acertou. A porta da carruagem se abre para ${tokenList(cleared.length, 1)}: ${cleared.length > 1 ? 'estão fora' : 'está fora'} da lista.`,
      [who, ...cleared],
    );
  });
  return suspects;
}

/** A votação das rosas negras: todos votam num dos caixões (menos no próprio). Devolve o mais votado. */
function blackRoses(ctx: MissionContext, coffins: readonly SimPlayer[], prompt: string, score: (voter: SimPlayer, suspect: SimPlayer) => number): SimPlayer {
  // O jogador deixa a rosa primeiro: quem confia nele tende a segui-lo.
  const human = ctx.players.find((p) => ctx.isHuman(p));
  const lead = human && ctx.askPerson({ id: 'funeral-vote', prompt, playerIds: [] }, coffins.filter((p) => p !== human));
  const pull = (voter: SimPlayer, p: SimPlayer) => (human && p === lead ? (ctx.matrix.get(voter.id, human.id).trust - 30) * 0.6 : 0);
  // O boato do cortejo: o castelo erra junto, não cada um por si.
  const rumor = new Map(coffins.map((p) => [p, ctx.rng() * 45]));
  const voters = human ? [human, ...ctx.players.filter((p) => p !== human)] : ctx.players;
  const ballots = voters.map((voter) => {
    if (voter === human) return { voter, target: lead! };
    const target = top(coffins.filter((p) => p !== voter), (p) => score(voter, p) + pull(voter, p) + (isTraitor(voter) ? 0 : rumor.get(p)!), 1)[0];
    return { voter, target };
  });
  for (const { voter, target } of ballots) ctx.vote(voter, target);
  // Empate: vale a escolha de quem mais pesa no grupo entre os que votaram nos empatados.
  const votesFor = (p: SimPlayer) => ballots.filter((b) => b.target === p);
  const most = Math.max(...coffins.map((p) => votesFor(p).length));
  const tied = coffins.filter((p) => votesFor(p).length === most);
  return top(tied, (p) => Math.max(...votesFor(p).map((b) => b.voter.traits.influence)), 1)[0];
}

function poisonFuneral(ctx: MissionContext, victim: SimPlayer, prize: number) {
  const gifts = ctx.facts.dinner!.gifts;
  ctx.say('Um caixão vazio, cavalos pretos e véus. Alguém neste cortejo já bebeu o veneno e não sabe. Quem acertar as perguntas tira inocentes da lista.');
  const coffins = procession(ctx, victim);
  ctx.say(`No bosque, ${coffins.length} caixões abertos. Diante deles: ${tokenList(coffins.length)}. Só um está condenado(a).`, coffins);

  // As pistas são as do jantar: quem aceitou o quê, e de quem.
  const clues = gifts.filter((g) => coffins.some((p) => p.id === g.toId));
  for (const clue of clues.slice(0, 6)) {
    const [to, from] = [clue.toId, clue.fromId].map((id) => ctx.players.find((p) => p.id === id));
    if (to && from) ctx.say(`Alguém lembra: no jantar, {user} aceitou ${clue.item} de {user1}.`, [to, from]);
  }

  const named = blackRoses(ctx, coffins, 'Cada um deixa uma rosa negra num caixão. Quem você acha que foi envenenado(a) no jantar? A sua rosa é a primeira, e quem confia em você pode segui-la. Se a maioria errar, a pessoa envenenada morre.', (voter, p) => {
    // O Traidor sabe a resposta e empurra o grupo para longe dela.
    if (isTraitor(voter)) return (p === victim ? -60 : 0) + ctx.rng() * 40;
    const received = gifts.filter((g) => g.toId === p.id);
    const worst = Math.max(0, ...received.map((g) => ctx.matrix.suspicion(voter.id, g.fromId)));
    return (received.length ? 25 : 0) + worst * 0.5 + (p === victim ? voter.traits.insight * 0.2 : 0) + ctx.rng() * 45;
  });

  const saved = named === victim;
  ctx.twists.verdict = { victimId: victim.id, saved };
  if (saved) {
    ctx.reveal('A maioria das rosas está aos pés de {user}. É a resposta certa: o antídoto chega a tempo e {user} continua no jogo.', [victim]);
    return { prizeEarned: prize, shieldIds: [] };
  }
  ctx.say('A maioria das rosas está aos pés de {user}. {user} respira fundo... e continua respirando. O castelo errou.', [named]);
  ctx.murder('{user} leva a mão ao peito e cai para trás. Era quem tinha bebido o veneno: o caixão se fecha, e o dinheiro é enterrado junto.', victim);
  return { prizeEarned: 0, shieldIds: [] };
}

/** Sem jantar na véspera (missão solta no roteiro): os caixões são de quem o grupo acha que os Traidores querem. */
function quietFuneral(ctx: MissionContext, prize: number) {
  ctx.say('Um caixão, uma carruagem e véus pretos. Ninguém morreu ainda: o funeral é de quem os Traidores mais querem ver ali dentro.');
  if (!ctx.traitors.length) {
    ctx.say('Mas ninguém responde pelos Traidores, e o grupo recebe só a metade do prêmio.');
    return { prizeEarned: prize / 2, shieldIds: [] };
  }
  const { targetId } = decideMurder(ctx.rng, ctx.matrix, ctx.traitors, ctx.players);
  const target = ctx.players.find((p) => p.id === targetId);
  const coffins = procession(ctx, target);
  ctx.say(`Diante dos caixões abertos ficam ${tokenList(coffins.length)}.`, coffins);
  const named = blackRoses(ctx, coffins, 'Cada um deixa uma rosa negra num caixão. Quem os Traidores mais querem eliminar?', (voter, p) =>
    isTraitor(voter) ? (p === target ? -40 : 0) + ctx.rng() * 40 : p.traits.influence * 0.5 + ctx.popularity(p) * 0.3 + ctx.rng() * 50,
  );
  if (named === target) {
    ctx.say('A maioria apontou {user}. Os Traidores confirmam por escrito: era esse o nome. O prêmio veio inteiro.', [named]);
    return { prizeEarned: prize, shieldIds: [] };
  }
  ctx.say('A maioria apontou {user}. Errou, e o dinheiro foi enterrado junto com o caixão.', [named]);
  return { prizeEarned: 0, shieldIds: [] };
}
