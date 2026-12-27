import { FIRE_CIRCLE_VULNERABLE } from '../../rules';
import { chance, clamp } from '../random';
import { isTraitor, SimPlayer } from '../traits';
import { tokenList } from '../tokens';
import { MissionContext } from './MissionContext';

/**
 * O Círculo de Fogo (EUA T2, episódio 7, "Blood on Their Hands"): no lugar da mesa redonda, uma corrente de proteção.
 * A dupla que ganhou os escudos na floresta salva alguém; quem foi salvo salva o próximo, e assim por diante, até
 * sobrarem cinco sem tocha. Ninguém é banido, e nesta noite só esses podem ser assassinados.
 */
export interface FireCircleOutcome {
  safe: SimPlayer[];
  vulnerable: SimPlayer[];
}

/** Quantos ficam sem proteção: cinco, como no programa; com o castelo mais vazio, metade de quem não tem escudo. */
export function vulnerableCount(unprotected: number): number {
  return unprotected > FIRE_CIRCLE_VULNERABLE ? FIRE_CIRCLE_VULNERABLE : Math.ceil(unprotected / 2);
}

export function lightTheCircle(ctx: MissionContext, starterIds: readonly string[]): FireCircleOutcome {
  const starters = ctx.players.filter((p) => starterIds.includes(p.id));
  const safe = starters.length ? starters : ctx.pick(1);
  let dark = ctx.players.filter((p) => !safe.includes(p));
  const left = vulnerableCount(dark.length);
  ctx.say('Não há mesa redonda esta noite. No pátio, um círculo de tochas apagadas, uma para cada jogador. Ninguém será banido.');
  ctx.say(
    `${safe.length > 1 ? 'Com os escudos da floresta, {user} e {user1} acendem as primeiras tochas' : 'Com o escudo da floresta, {user} acende a primeira tocha'}. Quem recebe o fogo está a salvo e escolhe o próximo, até restarem ${left} no escuro. Só esses podem ser assassinados esta noite.`,
    safe,
  );

  const human = ctx.players.find((p) => ctx.isHuman(p));
  // O jogador no escuro pode tentar se salvar uma vez, antes da primeira escolha.
  const plea = human && dark.includes(human) && dark.length > left ? askPlea(ctx, human, safe[0]) : 'quiet';

  let holders = [...safe];
  while (dark.length > left) {
    const chosen = human && holders.includes(human) ? humanSaves(ctx, human, holders, dark, dark.length - left) : npcSaves(ctx, holders, dark, human, plea);
    dark = dark.filter((p) => p !== chosen);
    safe.push(chosen);
    for (const holder of holders) {
      ctx.matrix.adjust(chosen.id, holder.id, { liking: 10, trust: 9, hatred: -5 });
      // Quem se achava próximo e ficou no escuro não esquece.
      for (const p of dark) if (ctx.matrix.get(p.id, holder.id).liking >= 65) ctx.matrix.adjust(p.id, holder.id, { trust: -5, liking: -4 }, 0.6 + p.traits.grudge / 125);
    }
    ctx.say(holders.length > 1 ? '{user} e {user1} cochicham e levam o fogo até {user2}. A tocha acende: está a salvo.' : '{user} caminha até {user1} e acende a tocha. Está a salvo.', [...holders, chosen]);
    holders = [chosen];
  }

  ctx.reveal(`O fogo para. No escuro ficam ${tokenList(dark.length)}: esta noite, só um deles pode ser assassinado.`, dark);
  const bitter = ctx.pick(1, (p) => p.traits.volatility + p.traits.paranoia, dark.filter((p) => !ctx.isHuman(p)))[0];
  const favored = bitter && ctx.pick(1, (p) => 110 - ctx.matrix.get(bitter.id, p.id).trust, safe.filter((p) => !ctx.isHuman(p) || safe.length === 1))[0];
  if (bitter && favored) {
    ctx.say('{user} não se conforma: "Alguém aí acabou de salvar um Traidor. E eu estou olhando para {user1}."', [bitter, favored]);
    ctx.spread(bitter, favored, -4);
  }
  return { safe, vulnerable: dark };
}

type Plea = 'speak' | 'deal' | 'quiet';

function askPlea(ctx: MissionContext, human: SimPlayer, holder: SimPlayer): Plea {
  const plea = ctx.choose(
    'circle-plea',
    'O fogo está com {user}, e a sua tocha está apagada. Antes da primeira escolha, o que você faz?',
    {
      speak: 'Pedir em voz alta que me salvem',
      deal: 'Prometer, em voz baixa, retribuir a quem me salvar',
      quiet: 'Ficar em silêncio e observar quem salva quem',
    },
    [holder],
  );
  if (plea === 'speak') {
    for (const p of ctx.players) if (p !== human) ctx.matrix.adjust(p.id, human.id, { trust: -2 }, 0.5 + p.traits.paranoia / 100);
    ctx.say('{user} deu um passo à frente e pediu o fogo. Alguns se comoveram; outros anotaram o desespero.', [human]);
  } else if (plea === 'deal') {
    ctx.say('{user} andou pelo círculo cochichando promessas.', [human]);
  }
  return plea;
}

function humanSaves(ctx: MissionContext, human: SimPlayer, holders: readonly SimPlayer[], dark: readonly SimPlayer[], remaining: number): SimPlayer {
  const partner = holders.find((p) => p !== human);
  return ctx.askPerson(
    {
      id: 'circle-save',
      prompt: `${partner ? 'O fogo é seu e de {user}, que deixa a escolha com você.' : 'A sua tocha está acesa: você está a salvo.'} ${remaining === 1 ? 'É a última tocha.' : `Ainda dá para acender ${remaining}.`} Quem você salva? Essa pessoa escolhe a próxima.`,
      playerIds: partner ? [partner.id] : [],
    },
    dark,
  );
}

/** Quem um personagem salva: aliados e quem ele quer bem. O Traidor guarda no escuro quem quer matar. */
function npcSaves(ctx: MissionContext, holders: readonly SimPlayer[], dark: readonly SimPlayer[], human: SimPlayer | undefined, plea: Plea): SimPlayer {
  const pull = (p: SimPlayer) =>
    holders.reduce((sum, holder) => {
      const f = ctx.matrix.get(holder.id, p.id);
      let score = f.liking + f.trust - f.hatred * 1.2 + (f.allied ? 60 : 0);
      if (isTraitor(holder)) score += isTraitor(p) ? 15 : -ctx.matrix.suspicion(p.id, holder.id) * 0.6;
      if (p === human && plea === 'speak') score += human.traits.influence * 0.5;
      if (p === human && plea === 'deal') score += chance(ctx.rng, clamp(f.trust / 100, 0.1, 0.9)) ? 45 : -25;
      return sum + score;
    }, 0) / holders.length;
  return ctx.pick(1, (p) => Math.max(1, pull(p)) ** 2, dark)[0];
}
