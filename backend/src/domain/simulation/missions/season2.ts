import { publicSuspicion } from '../decisions';
import { chance, clamp, shuffle } from '../random';
import { isTraitor, SimPlayer } from '../traits';
import { MissionContext, MissionDefinition } from './MissionContext';
import { tokenList } from '../tokens';
import { funeral } from './dinner';
import { byInfluence, top, variant } from './helpers';
import { answerQuestion, castQuestions } from './quiz';

/**
 * Missões da 2ª temporada de The Traitors. EUA e Reino Unido (ambas de 2024) dividem várias provas,
 * com ordem e valores próprios. Nas duas, o cemitério arma a taça envenenada: a noite vira um jantar (dinner.ts) e a
 * missão seguinte, um funeral. Na americana, a floresta em duplas termina no Círculo de Fogo (fireCircle.ts);
 * só a britânica tem a masmorra (os traidores só podem matar um dos condenados) e o monumento (sem assassinato).
 *
 * Todas as provas americanas perguntam algo ao jogador (modo Jogador). Nas simuladas, cada um decide pelo perfil.
 */

const US = 'EUA T2';
const UK = 'Reino Unido T2';

/** O jogador humano, se está na missão. */
const humanIn = (ctx: MissionContext): SimPlayer | undefined => ctx.players.find((p) => ctx.isHuman(p));

/** Pensa mais em si do que no grupo? (Quem larga a prova para procurar escudo.) */
const goesForShield = (ctx: MissionContext, p: SimPlayer) => chance(ctx.rng, clamp(0.45 - (p.traits.loyalty - 50) / 150 + (isTraitor(p) ? -0.15 : 0), 0.08, 0.8));

const beacon: MissionDefinition = {
  key: 'beacon',
  origin: US,
  name: 'O Farol',
  description:
    'Amarrados a um poste, os jogadores se soltam, juntam as peças do quebra-cabeça e acendem o farol em 40 minutos: ou o prêmio inteiro, ou nada. Há três escudos à vista, dois dentro do lago e um em terra; quem vai atrás deles larga o grupo.',
  prizeAvailable: 30000,
  effects: ['SHIELDS'],
  play(ctx) {
    ctx.say('Cordas nos pulsos, um lago gelado e um farol apagado na margem. Três escudos brilham ao longe: dois na água, um em terra.');
    const human = humanIn(ctx);
    const knots = human && ctx.choose('beacon-knots', 'Você está amarrado(a) ao poste com todo mundo. Como se solta?', {
      patient: 'Seguir a corda com calma, nó por nó',
      force: 'Puxar com força: ou sai rápido, ou aperta mais',
      help: 'Soltar primeiro quem está ao lado',
    });
    const freed = ctx.players.filter((p) => {
      if (p !== human) return ctx.attempt(p, 38);
      return ctx.attempt(p, knots === 'force' ? 60 : 25);
    });
    if (human && knots === 'help') {
      const [neighbor] = ctx.pick(1, () => 1, ctx.players.filter((p) => p !== human));
      if (neighbor) {
        if (!freed.includes(neighbor)) freed.push(neighbor);
        ctx.matrix.adjust(neighbor.id, human.id, { liking: 8, trust: 7 });
        ctx.say('{user} soltou {user1} antes de cuidar das próprias cordas.', [human, neighbor]);
      }
    }
    ctx.say(`${freed.length} de ${ctx.players.length} se soltaram a tempo de ajudar.`);

    // Os três escudos: quem corre atrás deles não carrega peças.
    const spots = [
      { id: 'lake', count: 2, difficulty: 58, text: '{user} mergulhou no lago gelado e voltou com um escudo.' },
      { id: 'land', count: 1, difficulty: 48, text: '{user} correu até a colina e agarrou o escudo em terra.' },
    ] as const;
    const plan = new Map<SimPlayer, string>();
    for (const p of freed) {
      if (p === human) {
        const goal = ctx.choose('beacon-goal', 'Você está livre! O grupo corre para as peças do farol. E você?', {
          puzzle: 'Carregar peças com o grupo',
          lake: 'Mergulhar atrás dos dois escudos do lago',
          land: 'Correr para o único escudo em terra',
        });
        plan.set(p, goal);
      } else plan.set(p, goesForShield(ctx, p) ? ctx.oneOf(['lake', 'lake', 'land']) : 'puzzle');
    }
    const shielded: SimPlayer[] = [];
    for (const spot of spots) {
      const seekers = freed.filter((p) => plan.get(p) === spot.id);
      const winners = top(seekers.filter((p) => ctx.attempt(p, spot.difficulty)), (p) => p.traits.skill + ctx.rng() * 40, spot.count);
      for (const winner of winners) ctx.shield(spot.text, [winner]);
      shielded.push(...winners);
      for (const p of seekers) if (!winners.includes(p)) for (const o of ctx.players) if (o !== p) ctx.matrix.adjust(o.id, p.id, { trust: -2 });
    }

    const builders = freed.filter((p) => plan.get(p) === 'puzzle');
    const pieces = builders.filter((p) => ctx.attempt(p, 42)).length;
    const needed = Math.max(2, Math.ceil(ctx.players.length * 0.3));
    const lit = pieces >= needed;
    ctx.say(lit ? `${tokenList(Math.min(3, builders.length))} encaixam a última peça e o farol acende sobre o lago.` : `O relógio zera com ${pieces} de ${needed} partes montadas. O farol continua apagado.`, lit ? builders.slice(0, 3) : []);
    ctx.chatter(2);
    return { prizeEarned: lit ? 30000 : 0, shieldIds: shielded.map((p) => p.id) };
  },
};

const scarecrows: MissionDefinition = {
  key: 'scarecrows',
  origin: US,
  name: 'Os Espantalhos',
  description:
    'Em três grupos, cada um responde a três perguntas sobre os próprios jogadores: a resposta é o espantalho que guarda a chave. Depois, no campo, dez moedas de ouro e três escudos escondidos na palha, em 30 minutos.',
  prizeAvailable: 20000,
  effects: ['SHIELDS'],
  play(ctx) {
    ctx.say('Um campo de espantalhos com o rosto de cada jogador. As perguntas são sobre vocês mesmos, e a resposta certa tem a chave no bolso.');
    const human = humanIn(ctx);
    const groups = ctx.teams(3).filter((g) => g.length);
    const questions = castQuestions(ctx);
    let keys = 0;
    let asked = 0;
    groups.forEach((group, g) => {
      let right = 0;
      const npcs = group.filter((p) => p !== human);
      for (let q = 0; q < 3; q++) {
        const question = questions[asked++ % Math.max(1, questions.length)];
        // No grupo do jogador, ele responde à primeira e à última.
        const who = human && group.includes(human) && (q !== 1 || !npcs.length) ? human : ctx.pick(1, (p) => p.traits.insight + 10, npcs)[0];
        if (question && answerQuestion(ctx, who, question, 'scarecrow-question', `Pergunta ${q + 1} de 3 do seu grupo:`)) right++;
      }
      keys += right;
      ctx.say(`O grupo de ${tokenList(Math.min(3, group.length))} achou ${right} de 3 chaves.`, group.slice(0, 3));
    });

    const spot = human && ctx.choose('scarecrow-search', `Com ${keys} de 9 chaves, as caixas de ferramentas se abrem e começa a busca. O que você procura na palha?`, {
      gold: 'Moedas de ouro, espantalho por espantalho',
      shield: 'O peso de um escudo escondido',
      follow: 'Seguir quem parece saber onde procurar',
    });
    // Mais chaves, mais ferramentas e mais tempo de busca.
    const ease = 78 - keys * 4;
    let coins = 0;
    const shielded: SimPlayer[] = [];
    for (const p of ctx.players) {
      const wantsShield = p === human ? spot === 'shield' : goesForShield(ctx, p);
      if (wantsShield && shielded.length < 3 && ctx.attempt(p, 72)) {
        shielded.push(p);
        ctx.shield('{user} rasgou um espantalho de cima a baixo e tirou de dentro um escudo.', [p]);
      } else if (!wantsShield && coins < 10 && ctx.attempt(p, p === human && spot === 'gold' ? ease - 15 : ease)) {
        coins++;
        ctx.say('{user} achou uma moeda de ouro no meio da palha.', [p]);
      }
    }
    if (human && spot === 'follow') {
      const guide = top(ctx.players.filter((p) => p !== human), (p) => p.traits.skill, 1)[0];
      ctx.matrix.adjust(guide.id, human.id, { liking: 4, trust: 3 });
      if (coins < 10 && ctx.attempt(guide, 35, [human])) {
        coins++;
        ctx.say('{user} foi atrás de {user1}, e juntos os dois acharam mais uma moeda.', [human, guide]);
      }
    }
    ctx.say(`${coins} de 10 moedas saíram do campo.`);
    ctx.chatter(1);
    return { prizeEarned: coins * 2000, shieldIds: shielded.map((p) => p.id) };
  },
};

const cemetery: MissionDefinition = {
  key: 'cemetery',
  origin: US,
  name: 'O Cemitério',
  description:
    'À noite, quinze minutos para tirar ouro de túmulos e criptas. Holofotes caçam quem se mexe: quem é pego perde tudo o que carrega, e o ouro só conta no carrinho da entrada. Nesta noite não há torre: há um jantar, e alguém será envenenado à vista de todos.',
  prizeAvailable: 20000,
  effects: ['SHIELDS', 'POISON'],
  play(ctx) {
    ctx.say('Neblina, túmulos abertos e dois holofotes varrendo o cemitério. Ouro na mão não vale nada: só o que chega ao carrinho.');
    const human = humanIn(ctx);
    const load = 20000 / (ctx.players.length * 1.4);
    let banked = 0;
    let shieldsLeft = 3;
    const caught: SimPlayer[] = [];
    const shielded: SimPlayer[] = [];

    for (const p of ctx.players) {
      if (p === human) {
        banked += humanRaid(ctx, p, load, () => {
          if (!shieldsLeft) return false;
          shieldsLeft--;
          shielded.push(p);
          return true;
        });
        continue;
      }
      // Quem vai às criptas arrisca mais: é lá que estão os escudos.
      const crypt = goesForShield(ctx, p);
      if (!ctx.attempt(p, crypt ? 58 : 40)) {
        caught.push(p);
        continue;
      }
      if (crypt && shieldsLeft && chance(ctx.rng, 0.6)) {
        shieldsLeft--;
        shielded.push(p);
        ctx.shield('{user} saiu de uma cripta com um escudo debaixo do casaco.', [p]);
      } else banked += load * (0.8 + ctx.rng() * 1.2);
    }
    if (caught.length) ctx.say(`O holofote pegou ${tokenList(Math.min(caught.length, 3))}${caught.length > 3 ? `, e mais ${caught.length - 3}` : ''}. O ouro deles ficou no chão.`, caught.slice(0, 3));
    ctx.chatter(1);
    if (ctx.traitors.length && !ctx.facts.poisonUsed) {
      ctx.twists.poisonTonight = true;
      ctx.secret('Na volta ao castelo, os Traidores recebem uma ordem: esta noite não há torre. Há um jantar, um frasco de veneno e muitas testemunhas.');
    }
    if (ctx.facts.poisonUsed) ctx.say('Desta vez não há jantar nem veneno: a torre volta a acender esta noite.');
    return { prizeEarned: Math.min(20000, Math.round(banked / 500) * 500), shieldIds: shielded.map((p) => p.id) };
  },
};

/** O jogador no cemitério: a cada túmulo, levar o ouro ao carrinho ou arriscar mais um. Devolve o que ele salvou. */
function humanRaid(ctx: MissionContext, human: SimPlayer, load: number, takeShield: () => boolean): number {
  const path = ctx.choose('cemetery-path', 'O holofote passa e você tem alguns segundos. Para onde corre?', {
    graves: 'Para os túmulos rasos, perto da entrada',
    crypts: 'Para as criptas do fundo, onde pode haver escudo',
  });
  const deep = path === 'crypts';
  if (deep && ctx.attempt(human, 55) && takeShield()) ctx.shield('{user} empurrou a tampa de uma cripta e encontrou um escudo.', [human]);
  let carrying = load * (deep ? 1.4 : 0.9);
  for (let risk = 0; risk < 3; risk++) {
    const more = ctx.choose('cemetery-risk', `Você carrega ${ctx.worth(Math.round(carrying / 100) * 100)} em ouro. O holofote está voltando.`, {
      bank: 'Correr até o carrinho e garantir',
      more: 'Abrir mais um túmulo antes de voltar',
    });
    if (more === 'bank') break;
    if (!ctx.attempt(human, 48 + risk * 14 + (deep ? 8 : 0))) {
      ctx.say('A luz parou em cima de {user}. O ouro que carregava rolou pela grama: perdeu tudo.', [human]);
      return 0;
    }
    carrying += load;
  }
  ctx.say(`{user} chegou ao carrinho com ${ctx.worth(Math.round(carrying / 100) * 100)} em ouro.`, [human]);
  return carrying;
}

const BIRDS = [
  { name: 'Coruja', call: 'huuu... hu-huuu, grave e demorado' },
  { name: 'Cuco', call: 'cu-cu, cu-cu, sempre duas notas' },
  { name: 'Corvo', call: 'crá! crá! áspero, de garganta' },
  { name: 'Pica-pau', call: 'toc-toc-toc-toc, batendo a língua sem parar' },
  { name: 'Gaivota', call: 'aaá-aá-aá, uma risada estridente' },
  { name: 'Pombo', call: 'prrru, prrru, tremido no peito' },
  { name: 'Pavão', call: 'miii-aau, um grito quase de gato' },
  { name: 'Pato', call: 'quá-quá-quá, curto e anasalado' },
] as const;

const birdCalls: MissionDefinition = {
  key: 'bird-calls',
  origin: US,
  name: 'O Canto dos Pássaros',
  description:
    'Três duplas de corredores encontram pássaros pela propriedade e imitam o canto pelo rádio; no castelo, o outro grupo precisa adivinhar qual é. São seis pássaros, e o do Jardim Murado vale escudo para a dupla que o imitar.',
  prizeAvailable: 15000,
  effects: ['SHIELDS'],
  play(ctx) {
    ctx.say('Cucos, corujas e corvos. Pelo rádio, só vozes humanas tentando parecer pássaros.');
    const human = humanIn(ctx);
    const side = human && ctx.choose('birds-side', 'Três duplas correm pela propriedade imitando pássaros; o resto adivinha do castelo. Onde você quer ficar?', {
      run: 'Correr com uma dupla e imitar os pássaros',
      castle: 'Ficar no castelo e adivinhar pelo rádio',
    });
    const others = shuffle(ctx.rng, ctx.players.filter((p) => p !== human));
    const count = Math.min(6, Math.max(2, Math.floor(ctx.players.length / 2)));
    const runners = side === 'run' ? [human!, ...others.slice(0, count - 1)] : others.slice(0, Math.min(count, others.length - 1));
    const castle = ctx.players.filter((p) => !runners.includes(p));
    const pairs = Array.from({ length: Math.ceil(runners.length / 2) }, (_, i) => runners.slice(i * 2, i * 2 + 2));
    const birds = shuffle(ctx.rng, BIRDS).slice(0, 6);
    const garden = ctx.between(0, 5);
    let hits = 0;
    let shielded: SimPlayer[] = [];
    birds.forEach((bird, i) => {
      const pair = pairs[i % pairs.length];
      const singer = human && pair.includes(human) ? human : ctx.pick(1, (p) => p.traits.sociability + p.traits.skill, pair)[0];
      // O jogador no castelo adivinha dois dos seis; os outros ficam com quem estiver mais atento.
      const guesser = human && castle.includes(human) && i % 3 === 0 ? human : ctx.pick(1, (p) => p.traits.insight + 10, castle.filter((p) => p !== human || castle.length === 1))[0];
      const decoys = shuffle(ctx.rng, BIRDS.filter((b) => b !== bird)).slice(0, 2);
      const choices = shuffle(ctx.rng, [bird, ...decoys]);
      let clear: boolean;
      if (singer === human) {
        const call = ctx.ask({ id: 'birds-call', prompt: `Pássaro ${i + 1}: na placa está escrito "${bird.name}". O rádio está aberto. Que som você faz?`, playerIds: [], options: choices.map((b) => ({ id: b.name, label: b.call })) });
        clear = call === bird.name;
      } else clear = ctx.attempt(singer, 45);
      let guessed: boolean;
      if (guesser === human) {
        // Com a imitação ruim, o que chega pelo rádio é o canto de outro pássaro.
        const heard = clear ? bird : decoys[0];
        const answer = ctx.ask({
          id: 'birds-guess',
          prompt: `Pássaro ${i + 1}. No rádio, {user} capricha: "${heard.call}". Que pássaro é esse?`,
          playerIds: [singer.id],
          options: choices.map((b) => ({ id: b.name, label: b.name })),
        });
        guessed = answer === bird.name;
      } else guessed = clear && ctx.attempt(guesser, 35);
      const where = i === garden ? ', o do Jardim Murado' : '';
      if (!guessed) {
        ctx.say(`Pássaro ${i + 1}${where}: {user} imitou algo entre um pato e uma sirene, e {user1} errou.`, [singer, guesser]);
        return;
      }
      hits++;
      ctx.say(`Pássaro ${i + 1}${where}: a imitação de {user} foi perfeita e {user1} cravou: ${bird.name.toLowerCase()}.`, [singer, guesser]);
      if (i === garden) {
        shielded = pair;
        ctx.shield(pair.length > 1 ? 'O pássaro do Jardim Murado valia mais: {user} e {user1} ganham escudos.' : 'O pássaro do Jardim Murado valia mais: {user} ganha escudo.', pair);
      }
    });
    ctx.chatter(1);
    return { prizeEarned: hits * 2500, shieldIds: shielded.map((p) => p.id) };
  },
};

/** O vento do dia e a mira que o corrige. */
const WINDS = [
  { sign: 'As bandeiras do castelo apontam para você: vento contra.', aim: 'strong' },
  { sign: 'As bandeiras apontam para o alvo: vento a favor.', aim: 'soft' },
  { sign: 'As bandeiras estão caídas: nem uma brisa.', aim: 'steady' },
] as const;

const catapult: MissionDefinition = {
  key: 'catapult',
  origin: US,
  name: 'A Catapulta',
  description:
    'Uma hora para achar as peças, montar a catapulta e acertar o alvo com a bala de ouro. Antes dela, cada um dispara a própria bala de escudo: a que cair mais perto do centro protege o dono.',
  prizeAvailable: 20000,
  effects: ['SHIELDS'],
  play(ctx) {
    ctx.say('Rodas, cordas, uma alavanca gigante e uma bala de canhão dourada. O relógio marca uma hora.');
    const human = humanIn(ctx);
    const job = human && ctx.choose('catapult-job', 'O grupo se divide. O que você faz na primeira meia hora?', {
      gather: 'Correr atrás das peças pela propriedade',
      build: 'Ler o projeto e montar a estrutura',
      lead: 'Dar as ordens e coordenar todo mundo',
    });
    const working = ctx.players.filter((p) => ctx.attempt(p, p === human && job !== 'lead' ? 30 : 45)).length;
    let bonus = 0;
    if (human && job === 'lead') {
      const heard = chance(ctx.rng, clamp((human.traits.influence + ctx.popularity(human)) / 140, 0.15, 0.9));
      bonus = heard ? 2 : -1;
      for (const p of ctx.players) if (p !== human) ctx.matrix.adjust(p.id, human.id, heard ? { trust: 3 } : { liking: -3 });
      ctx.say(heard ? '{user} tomou a frente, e pela primeira vez no dia todos se entenderam.' : '{user} quis mandar em todos ao mesmo tempo. Ninguém obedeceu.', [human]);
    }
    const assembled = working + bonus >= Math.ceil(ctx.players.length / 2);
    ctx.say(assembled ? 'A catapulta ficou de pé, firme.' : 'Faltaram peças: a catapulta ficou torta, mas vai assim mesmo.');

    const wind = ctx.oneOf(WINDS);
    const shots = ctx.players.map((p) => {
      let distance = clamp(26 - p.traits.skill * 0.12 + ctx.rng() * 20 - 10, 1, 60);
      if (p === human) {
        const aim = ctx.choose('catapult-aim', `Sua vez com a bala de escudo: a mais perto do centro protege o dono. ${wind.sign} Quanta força você põe na alavanca?`, {
          soft: 'Pouca força',
          steady: 'Força média',
          strong: 'Tudo o que der',
        });
        distance = aim === wind.aim ? 1 + ctx.rng() * 17 : 18 + ctx.rng() * 25;
      }
      return { p, distance: Math.round(distance * 10) / 10 };
    });
    const mine = shots.find((s) => s.p === human);
    if (mine) ctx.say(`{user} puxou a alavanca. A bala caiu a ${String(mine.distance).replace('.', ',')} metros do centro.`, [mine.p]);
    const best = top(shots, (s) => -s.distance, 1)[0];
    ctx.shield(`O tiro mais certeiro foi de {user}, a ${String(best.distance).replace('.', ',')} metros do centro: escudo.`, [best.p]);

    const shooter = byInfluence(ctx.players);
    const hit = ctx.attempt(shooter, assembled ? 35 : 70, ctx.players);
    ctx.say(hit ? 'Agora a bala de ouro. {user} solta a trava, e ela cai em cheio no alvo.' : 'Agora a bala de ouro. {user} solta a trava, e ela vai parar no lago.', [shooter]);
    ctx.chatter(2);
    return { prizeEarned: hit ? 20000 : 0, shieldIds: [best.p.id] };
  },
};

/** Duas cordas por parada: a da resposta certa aguenta, a outra derruba a dupla na lama. */
const TRIVIA: readonly { text: string; right: string; wrong: string }[] = [
  { text: 'Qual é o animal nacional da Escócia?', right: 'O unicórnio', wrong: 'O leão' },
  { text: 'O que cresce para baixo quando faz frio?', right: 'O pingente de gelo', wrong: 'A raiz do carvalho' },
  { text: 'Quantos lados tem um hexágono?', right: 'Seis', wrong: 'Oito' },
  { text: 'Quem traiu Júlio César?', right: 'Brutus', wrong: 'Nero' },
  { text: 'De que é feito o haggis?', right: 'De miúdos de ovelha', wrong: 'De peixe defumado' },
  { text: 'Quem foi envenenada por uma maçã?', right: 'A Branca de Neve', wrong: 'A Bela Adormecida' },
  { text: 'O que o lobo derruba com um sopro?', right: 'A casa de palha', wrong: 'A casa de tijolos' },
  { text: 'Qual ave dizem que nunca pode deixar a Torre de Londres?', right: 'O corvo', wrong: 'A coruja' },
  { text: 'Quanto mais se tira, maior fica. O que é?', right: 'O buraco', wrong: 'A sombra' },
  { text: 'Em que mês cai o Dia das Bruxas?', right: 'Outubro', wrong: 'Novembro' },
];

function bog(origin: string, prizeAvailable: number, american: boolean): MissionDefinition {
  return {
    key: 'bog',
    origin,
    name: 'O Pântano',
    description:
      'Em duplas, carregando ouro pela floresta: a cada parada, uma pergunta e dois caminhos. A resposta errada leva ao pântano ou a uma armadilha, e o ouro só conta se alguém da dupla chegar ao fim.' +
      (american ? ' A dupla que guardar o ouro mais rápido ganha escudos e começa o Círculo de Fogo, que toma o lugar da mesa redonda de hoje.' : ''),
    prizeAvailable,
    effects: american ? ['SHIELDS', 'FIRE_CIRCLE'] : [],
    play(ctx) {
      ctx.say('Lama até o joelho, cordas que se partem e ouro pesado nas costas. Ninguém atravessa a floresta sozinho.');
      const human = humanIn(ctx);
      const pairs = forestPairs(ctx, human);
      const share = prizeAvailable / pairs.length;
      let earned = 0;
      const results = pairs.map((duo) => {
        const run = human && duo.includes(human) ? humanCrossing(ctx, human, duo.find((p) => p !== human)!) : npcCrossing(ctx, duo);
        if (run.kept > 0) {
          earned += (share * run.kept) / 3;
          ctx.say(`{user} e {user1} chegaram em ${run.minutes} minutos com ${run.kept === 3 ? 'todo o ouro' : `${run.kept} de 3 sacos`}.`, duo);
        } else ctx.say('{user} e {user1} saíram do pântano cobertos de lama, sem um saco de ouro.', duo);
        return { duo, ...run };
      });
      // Vale a mais rápida entre as que guardaram ouro (se ninguém guardou, a que chegou primeiro).
      const banked = results.filter((r) => r.kept > 0);
      const best = american ? top(banked.length ? banked : results, (r) => -r.minutes - ctx.rng() * 0.5, 1)[0] : undefined;
      if (best) {
        ctx.shield('Os mais rápidos, {user} e {user1}, ganham escudos. E esta noite, o fogo começa na mão deles.', best.duo);
        ctx.twists.fireStarterIds = best.duo.map((p) => p.id);
      }
      ctx.chatter(1);
      return { prizeEarned: Math.min(prizeAvailable, Math.round(earned / 50) * 50), shieldIds: best ? best.duo.map((p) => p.id) : [] };
    },
  };
}

interface Crossing {
  minutes: number;
  /** Sacos de ouro que chegaram, de três. */
  kept: number;
}

/** Duplas por afinidade; o jogador escolhe a dele. Com número ímpar, alguém fica na chegada contando o ouro. */
function forestPairs(ctx: MissionContext, human: SimPlayer | undefined): [SimPlayer, SimPlayer][] {
  if (!human) return ctx.pairs();
  const partner = ctx.askPerson(
    { id: 'bog-partner', prompt: 'Hoje ninguém atravessa sozinho. Quem você chama para a sua dupla?', playerIds: [] },
    ctx.players.filter((p) => p !== human),
  );
  ctx.matrix.adjust(partner.id, human.id, { liking: 5, trust: 4 });
  const rest = shuffle(ctx.rng, ctx.players.filter((p) => p !== human && p !== partner));
  const pairs: [SimPlayer, SimPlayer][] = [[human, partner]];
  while (rest.length >= 2) {
    const a = rest.shift()!;
    const b = ctx.pick(1, (q) => ctx.matrix.get(a.id, q.id).liking + 10, rest)[0];
    rest.splice(rest.indexOf(b), 1);
    pairs.push([a, b]);
  }
  return pairs;
}

function npcCrossing(ctx: MissionContext, [a, b]: readonly SimPlayer[]): Crossing {
  const right = [a, b, a].filter((p) => ctx.attempt(p, 50, [p === a ? b : a])).length;
  return { minutes: 18 + (3 - right) * 6 + ctx.between(0, 6), kept: right };
}

function humanCrossing(ctx: MissionContext, human: SimPlayer, partner: SimPlayer): Crossing {
  let minutes = 16 + ctx.between(0, 5);
  let kept = 3;
  const trivia = shuffle(ctx.rng, TRIVIA);
  for (let stop = 0; stop < 2; stop++) {
    const { text, right, wrong } = trivia[stop];
    const guess = ctx.ask({
      id: 'bog-path',
      prompt: `Parada ${stop + 1}. Dois caminhos, uma placa em cada um. ${text}`,
      playerIds: [],
      options: shuffle(ctx.rng, [right, wrong]).map((o) => ({ id: o, label: o })),
    });
    if (guess === right) {
      ctx.say(`"${right}": o caminho é firme, e {user} e {user1} seguem com o ouro.`, [human, partner]);
      continue;
    }
    kept--;
    minutes += 7;
    ctx.matrix.adjust(partner.id, human.id, { trust: -2, hatred: 2 });
    ctx.say(`"${wrong}": o chão cede, e {user} e {user1} afundam até a cintura. Um saco de ouro some na lama.`, [human, partner]);
  }
  const diver = ctx.choose(
    'bog-scroll',
    'Última parada: o pergaminho com a saída está no meio do lamaçal. Quem entra para buscar?',
    { me: 'Eu entro', partner: `Pedir que ${partner.name} entre`, run: 'Ninguém: tentar achar a saída sem ele' },
    [],
  );
  if (diver === 'run') {
    const lucky = chance(ctx.rng, 0.4);
    if (!lucky) minutes += 9;
    ctx.say(lucky ? '{user} e {user1} deixaram o pergaminho para trás e acertaram a trilha no instinto.' : '{user} e {user1} deixaram o pergaminho para trás e andaram em círculos.', [human, partner]);
    return { minutes, kept };
  }
  const who = diver === 'me' ? human : partner;
  ctx.matrix.adjust(partner.id, human.id, diver === 'me' ? { liking: 5, trust: 4 } : { liking: -3 });
  if (ctx.attempt(who, 42)) ctx.say('{user} mergulhou na lama e voltou com o pergaminho entre os dentes.', [who]);
  else {
    minutes += 5;
    ctx.say('{user} demorou a achar o pergaminho no lamaçal. Outras duplas passaram correndo.', [who]);
  }
  return { minutes, kept };
}

const tunnels: MissionDefinition = {
  key: 'tunnels',
  origin: US,
  name: 'O Túnel da Fuga',
  description:
    'Cinco jogadores por vez rastejam por túneis escuros, guiados pelo rádio por quem ficou na cabana com o mapa. Cada pessoa que não sair antes do tempo acabar desconta do prêmio. Há um escudo escondido lá embaixo.',
  prizeAvailable: 20000,
  effects: ['SHIELDS'],
  play(ctx) {
    ctx.say(`Uma cabana, um alçapão e quilômetros de túnel. Cada um que ficar para trás custa ${ctx.worth(1000)}.`);
    const human = humanIn(ctx);
    const order = shuffle(ctx.rng, ctx.players);
    let shielded: SimPlayer | undefined;
    const stuck: SimPlayer[] = [];
    for (let start = 0; start < order.length; start += 5) {
      const crawlers = order.slice(start, start + 5);
      for (const crawler of crawlers) {
        const guides = ctx.players.filter((p) => p !== crawler && !crawlers.includes(p));
        const guide = guides.length ? ctx.pick(1, (p) => p.traits.insight + (p === human ? 0 : 10), guides.filter((p) => p !== human || guides.length === 1))[0] : undefined;
        if (crawler === human) {
          const run = humanTunnel(ctx, human, guide, !shielded);
          if (run.shield) shielded = human;
          if (!run.out) stuck.push(human);
          continue;
        }
        if (!shielded && goesForShield(ctx, crawler) && ctx.attempt(crawler, 85)) {
          shielded = crawler;
          ctx.shield('{user} tateou uma fresta na parede do túnel e saiu de lá com um escudo.', [crawler]);
        }
        // Alguns nunca acham a saída: a luz apaga, o rádio chia.
        if (!ctx.attempt(crawler, 45, guide ? [guide] : [])) stuck.push(crawler);
      }
    }
    if (stuck.length) ctx.say(`O tempo acabou com ${stuck.length} no escuro: ${tokenList(Math.min(3, stuck.length))}${stuck.length > 3 ? `, e mais ${stuck.length - 3}` : ''}.`, stuck.slice(0, 3));
    else ctx.say('O último alçapão se abre: todo mundo saiu do túnel.');
    ctx.chatter(1);
    return { prizeEarned: Math.max(0, 20000 - stuck.length * 1000), shieldIds: shielded ? [shielded.id] : [] };
  },
};

/** O jogador no túnel: confiar ou não em quem guia pelo rádio e, no caminho, um brilho que pode ser o escudo. */
function humanTunnel(ctx: MissionContext, human: SimPlayer, guide: SimPlayer | undefined, shieldThere: boolean): { out: boolean; shield: boolean } {
  let time = 3;
  if (guide) {
    const f = ctx.matrix.get(guide.id, human.id);
    // Quem não gosta de você (ou trabalha para a torre) pode errar de propósito.
    const honest = chance(ctx.rng, clamp(0.55 + (f.liking - f.hatred) / 160 - (isTraitor(guide) && !isTraitor(human) ? 0.2 : 0), 0.15, 0.95));
    const said = ctx.oneOf(['esquerda', 'direita']);
    const way = honest ? said : said === 'esquerda' ? 'direita' : 'esquerda';
    const turn = ctx.choose(
      'tunnel-turn',
      `Escuridão total e uma bifurcação. No rádio, {user} grita: "${said.charAt(0).toUpperCase()}${said.slice(1)}! Confia em mim!" Do lado ${way === 'direita' ? 'direito' : 'esquerdo'} parece vir um fio de ar.`,
      { esquerda: 'Esquerda', direita: 'Direita' },
      [guide],
    );
    if (turn !== way) time--;
    if (turn === said) ctx.matrix.adjust(guide.id, human.id, { liking: 3, trust: 3 });
    if (honest) ctx.matrix.adjust(human.id, guide.id, { trust: 5 });
    ctx.say(turn === way ? '{user} ouviu {user1} no rádio, escolheu o lado certo e seguiu rastejando.' : '{user} ouviu {user1} no rádio e deu de cara com uma parede.', [human, guide]);
  }
  let shield = false;
  const glint = ctx.choose('tunnel-glint', 'Algo brilha numa fresta da parede. Pode ser um escudo, pode ser só água. O relógio corre.', {
    reach: 'Parar e enfiar o braço na fresta',
    crawl: 'Seguir direto para a saída',
  });
  if (glint === 'reach') {
    time--;
    shield = shieldThere && chance(ctx.rng, 0.5);
    if (shield) ctx.shield('{user} enfiou o braço na fresta e puxou um escudo.', [human]);
    else ctx.say('{user} enfiou o braço na fresta: era só água parada.', [human]);
  }
  const out = ctx.attempt(human, time >= 3 ? 10 : time === 2 ? 38 : 70);
  ctx.say(out ? '{user} viu a luz do alçapão e saiu coberto(a) de terra.' : '{user} ouviu o sinal tocar ainda dentro do túnel.', [human]);
  return { out, shield };
}

const crossbows: MissionDefinition = {
  key: 'crossbows',
  origin: US,
  name: 'As Bestas',
  description:
    'Um vitral com o nome de cada jogador. Na sua vez, cada um atira com a besta no vitral de outra pessoa; o último inteiro vale escudo para o dono. Cada tiro errado custa dinheiro.',
  prizeAvailable: 25000,
  effects: ['SHIELDS'],
  play(ctx) {
    ctx.say(`Um vitral para cada nome. O último inteiro ganha o escudo, e cada tiro no vazio custa ${ctx.worth(250)}.`);
    const human = humanIn(ctx);
    let standing = [...ctx.players];
    let misses = 0;
    for (let shot = 0; standing.length > 1 && shot < ctx.players.length * 4; shot++) {
      const shooter = ctx.players[shot % ctx.players.length];
      const options = standing.filter((p) => p !== shooter);
      if (!options.length) continue;
      let steady = 0;
      let target: SimPlayer;
      if (shooter === human) {
        target = ctx.askPerson({ id: 'crossbow-target', prompt: `Sua vez com a besta. Restam ${standing.length} vitrais inteiros${standing.includes(human) ? ', e o seu é um deles' : ''}. Em qual você atira? O dono vai lembrar.`, playerIds: [] }, options);
        steady = 12;
      } else target = top(options, (p) => ctx.matrix.suspicion(shooter.id, p.id) + ctx.matrix.get(shooter.id, p.id).hatred + ctx.rng() * 45, 1)[0];
      if (!ctx.attempt(shooter, 55 - steady)) {
        misses++;
        ctx.say('{user} errou o vitral de {user1}. O prêmio encolheu.', [shooter, target]);
        continue;
      }
      standing = standing.filter((p) => p !== target);
      ctx.matrix.adjust(target.id, shooter.id, { hatred: 5, liking: -3 });
      ctx.say('{user} mirou no vitral de {user1}. Estilhaços para todo lado.', [shooter, target]);
    }
    const winner = standing.length === 1 ? standing[0] : undefined;
    if (winner) ctx.shield('O vitral de {user} foi o único que sobrou: escudo.', [winner]);
    else ctx.say('A noite caiu com mais de um vitral de pé: ninguém leva o escudo.');
    ctx.chatter(1);
    return { prizeEarned: Math.max(0, 25000 - misses * 250), shieldIds: winner ? [winner.id] : [] };
  },
};

const LOADS = {
  light: { label: 'Leve: poucas pepitas, passo firme', gold: 0.6, difficulty: 22 },
  medium: { label: 'Médio: um saco cheio', gold: 1, difficulty: 45 },
  heavy: { label: 'Pesado: tudo o que der para carregar', gold: 1.7, difficulty: 66 },
} as const;
type Load = keyof typeof LOADS;

const scales: MissionDefinition = {
  key: 'scales',
  origin: US,
  name: 'A Balança',
  description:
    'Cavar pepitas de ouro, atravessar plataformas flutuantes e depositar tudo numa balança gigante em 20 minutos. Quem cai na água perde a carga. Há um escudo enterrado no meio da lama.',
  prizeAvailable: 30000,
  effects: ['SHIELDS'],
  play(ctx) {
    ctx.say(`Pás, lama e plataformas que balançam sobre a água. Cada pepita na balança vale ${ctx.worth(150)}.`);
    const human = humanIn(ctx);
    const trips = 3;
    const share = 30000 / ctx.players.length / trips / 0.85;
    let earned = 0;
    let shielded: SimPlayer | undefined;

    const dig = human && ctx.choose('scales-dig', 'Onde você enfia a pá?', {
      surface: 'Na beirada, onde o ouro aparece à flor da terra',
      deep: 'No meio da lama, onde pode estar o escudo',
    });
    for (const p of ctx.players) {
      let trip = 0;
      const hunts = p === human ? dig === 'deep' : goesForShield(ctx, p);
      if (hunts) {
        // Cavar fundo custa uma viagem.
        trip = 1;
        if (!shielded && chance(ctx.rng, p === human ? 0.45 : 0.25)) {
          shielded = p;
          ctx.shield('{user} bateu com a pá em metal: era o escudo enterrado.', [p]);
        } else if (p === human) ctx.say('{user} cavou até o cotovelo e só achou pedra.', [p]);
      }
      let fell = 0;
      for (; trip < trips; trip++) {
        const load: Load = p === human
          ? ctx.choose('scales-load', `Viagem ${trip + 1} de ${trips}. As plataformas balançam. Quanto ouro você leva desta vez?`, { light: LOADS.light.label, medium: LOADS.medium.label, heavy: LOADS.heavy.label })
          : ctx.oneOf(['light', 'medium', 'medium', 'heavy'] as const);
        if (ctx.attempt(p, LOADS[load].difficulty)) earned += share * LOADS[load].gold;
        else {
          fell++;
          if (p === human) ctx.say('A plataforma virou e {user} caiu na água com a carga inteira.', [p]);
        }
      }
      if (p !== human && fell >= 2) ctx.say('{user} passou mais tempo na água do que em cima das plataformas.', [p]);
    }
    const total = Math.min(30000, Math.round(earned / 150) * 150);
    ctx.say(`A balança range e para: ${ctx.worth(total)} em ouro.`);
    ctx.chatter(1);
    return { prizeEarned: total, shieldIds: shielded ? [shielded.id] : [] };
  },
};

const finalPath: MissionDefinition = {
  key: 'final-path',
  origin: US,
  name: 'O Caminho Final',
  description: 'Os finalistas seguem a trilha até o barco para hastear a bandeira antes do tempo acabar; desvios pelo caminho escondem bandeiras extras que valem bônus.',
  prizeAvailable: 50000,
  effects: [],
  play(ctx) {
    ctx.say('A última trilha. Um barco, uma bandeira e desvios tentadores pelo caminho.');
    const human = humanIn(ctx);
    const clock = ctx.clock(60);
    clock.spend(26 + ctx.players.filter((p) => !ctx.attempt(p, 45, ctx.players)).length * 2 + ctx.between(0, 6));
    let extras = 0;
    const detours = ['uma ponte de corda sobre o rio', 'uma caverna atrás da cachoeira'];
    for (const [i, detour] of detours.entries()) {
      const leader = human ?? ctx.pick(1, (p) => p.traits.influence + 10)[0];
      const go = human
        ? ctx.choose('final-detour', `O grupo olha para você. O relógio marca ${clock.left} minutos, e o desvio ${i + 1} de 2 passa por ${detour}. Lá há bandeiras extras.`, {
            go: 'Arriscar o desvio',
            stay: 'Seguir direto para o barco',
          }) === 'go'
        : chance(ctx.rng, clock.left > 24 ? 0.7 : 0.3);
      if (!go) {
        ctx.say('{user} apontou para a frente: nada de desvios, o barco primeiro.', [leader]);
        continue;
      }
      const quick = ctx.attempt(leader, 48);
      clock.spend(quick ? 9 : 15);
      if (quick || ctx.happens(0.4)) {
        extras++;
        ctx.say(`{user} puxou o grupo por ${detour} e voltou com as bandeiras.`, [leader]);
      } else ctx.say(`{user} puxou o grupo por ${detour}, mas ninguém achou bandeira nenhuma.`, [leader]);
    }
    const arrived = clock.spend(8);
    ctx.say(arrived ? `Com ${clock.left} minutos no relógio, a bandeira subiu no mastro do barco.` : 'O tempo acabou com o barco à vista. A bandeira subiu tarde demais.');
    ctx.chatter(2);
    return { prizeEarned: arrived ? 40000 + extras * 5000 : extras * 5000, shieldIds: [] };
  },
};

const dungeon: MissionDefinition = {
  key: 'dungeon',
  origin: UK,
  name: 'A Masmorra',
  description: 'O grupo condena quatro jogadores à masmorra: esta noite, os traidores só podem matar um deles. Na missão, a equipe vencedora pode libertar um condenado.',
  prizeAvailable: 10000,
  effects: ['TARGETS'],
  play(ctx) {
    const ids = ctx.players.map((p) => p.id);
    const pressure = publicSuspicion(ctx.matrix, ctx.players);
    const condemned = top(ctx.players, (p) => (pressure.get(p.id) ?? 50) - ctx.matrix.toward(p.id, ids).liking * 0.5 + ctx.rng() * 20, Math.min(4, ctx.players.length - 1));
    ctx.say(`O grupo votou e condenou ${tokenList(condemned.length)} à masmorra. Um deles pode não voltar amanhã.`, condemned);
    const free = ctx.players.filter((p) => !condemned.includes(p));
    const [teamA, teamB] = [free.filter((_, i) => i % 2 === 0), free.filter((_, i) => i % 2 === 1)];
    let earned = 0;
    let winners: SimPlayer[] = teamA;
    const scoreA = teamA.filter((p) => ctx.attempt(p, 50, teamA)).length;
    const scoreB = teamB.filter((p) => ctx.attempt(p, 50, teamB)).length;
    earned = Math.min(10000, (scoreA + scoreB) * 1000);
    if (scoreB > scoreA) winners = teamB;
    let rescued: SimPlayer | undefined;
    if (winners.length && condemned.length) {
      const leader = byInfluence(winners);
      rescued = top(condemned, (p) => ctx.matrix.get(leader.id, p.id).trust + ctx.matrix.get(leader.id, p.id).liking + ctx.rng() * 20, 1)[0];
      ctx.matrix.adjust(rescued.id, leader.id, { liking: 12, trust: 10 });
      ctx.say('A equipe de {user} venceu e escolheu libertar {user1} da masmorra.', [leader, rescued]);
    }
    const remaining = condemned.filter((p) => p !== rescued);
    if (remaining.length) {
      ctx.twists.dungeonIds = remaining.map((p) => p.id);
      ctx.secret(`Na torre, os traidores já sabem: só podem escolher entre ${tokenList(remaining.length)}.`, remaining);
    }
    ctx.chatter(1);
    return { prizeEarned: earned, shieldIds: [] };
  },
};

const monument: MissionDefinition = {
  key: 'monument',
  origin: UK,
  name: 'O Monumento dos Traidores',
  description: 'Charadas destrancam o monumento dos traidores e revelam a espada sagrada. Quem a encontra pode ficar com um prêmio pessoal ou doá-lo ao pote. Se o monumento se abrir, não há assassinato nesta noite.',
  prizeAvailable: 7000,
  effects: ['NO_MURDER'],
  play(ctx) {
    ctx.say('Um monumento de pedra com quatro fechaduras e uma espada cravada lá dentro.');
    const solved = [0, 1, 2, 3].filter(() => ctx.attempt(ctx.pick(1, (p) => p.traits.insight + p.traits.skill)[0], 52)).length;
    let earned = solved * 1000;
    if (solved >= 3) {
      const finder = ctx.pick(1, (p) => p.traits.skill + ctx.rng() * 20)[0];
      ctx.say('O monumento se abriu. {user} ergueu a espada sagrada.', [finder]);
      if (chance(ctx.rng, finder.traits.loyalty / 100) || isTraitor(finder)) {
        earned += 3000;
        ctx.applaud(finder, 6);
        ctx.say('{user} recusou o prêmio pessoal e mandou tudo para o pote. O castelo aplaudiu de pé.', [finder]);
      } else {
        for (const p of ctx.players) if (p.id !== finder.id) ctx.matrix.adjust(p.id, finder.id, { trust: -4 });
        ctx.say('{user} ficou com o prêmio pessoal. O silêncio na sala disse tudo.', [finder]);
      }
      if (ctx.traitors.length) {
        ctx.twists.noMurderTonight = true;
        ctx.secret('Com o monumento aberto, a torre fica fechada esta noite: não haverá assassinato.');
      }
    }
    ctx.chatter(1);
    return { prizeEarned: Math.min(7000, earned), shieldIds: [] };
  },
};

/** EUA T2 (2024), na ordem da exibição; o caminho final é a última missão. */
export const US_SEASON_2_MISSIONS: readonly MissionDefinition[] = [beacon, scarecrows, cemetery, funeral, birdCalls, catapult, bog(US, 25000, true), tunnels, crossbows, scales];
export const US_SEASON_2_FINALE = finalPath;

/** Reino Unido T2 (2024), na ordem da exibição. */
export const UK_SEASON_2_MISSIONS: readonly MissionDefinition[] = [
  variant(beacon, { origin: UK, prizeAvailable: 15000 }),
  variant(birdCalls, { origin: UK, prizeAvailable: 6000 }),
  variant(scarecrows, { origin: UK, prizeAvailable: 10000 }),
  dungeon,
  variant(catapult, { origin: UK, prizeAvailable: 10000 }),
  variant(cemetery, { origin: UK, prizeAvailable: 10000 }),
  variant(funeral, { origin: UK, prizeAvailable: 7000 }),
  variant(crossbows, { origin: UK, prizeAvailable: 7000 }),
  variant(tunnels, { origin: UK, prizeAvailable: 8000 }),
  { ...bog(UK, 10000, false), name: 'O Percurso da Floresta' },
  monument,
];
export const UK_SEASON_2_FINALE = variant(finalPath, {
  origin: UK,
  prizeAvailable: 20000,
  name: 'As Bandeiras do Barco',
  description: 'Os finalistas seguem a trilha erguendo bandeiras até o barco em 60 minutos; desvios pelo caminho escondem bandeiras extras que valem bônus.',
});
