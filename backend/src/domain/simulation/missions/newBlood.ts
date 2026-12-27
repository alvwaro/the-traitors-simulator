import { SimPlayer } from '../traits';
import { MissionContext, MissionDefinition } from './MissionContext';
import { roundMoney, top } from './helpers';

/**
 * The Traitors: New Blood (EUA, 2026), episódio 7: o campo dos espantalhos. Ouro escondido entre os espantalhos
 * e quatro corações negros: quem acha um joga no barril de um rival e o tira da disputa. Quem guarda mais ouro
 * ganha um poder que só é revelado na mesa redonda: o Poder do Perdão (Shane perdoou Victor, em quem tinha votado).
 * Não entra na sequência normal: sai uma vez, no meio da temporada (ver finale.ts), se a temporada tiver o perdão.
 */
const ORIGIN = 'EUA New Blood';

/** Onde o jogador começa a procurar: quanto ouro rende e a chance de achar um coração. */
const FIELDS = {
  CORN: { label: 'No milharal: espantalhos colados uns nos outros, ouro miúdo mas quase garantido', gold: [0.8, 1.1], heart: 0.6, skill: -10 },
  BARN: { label: 'Perto do celeiro: poucos espantalhos, mas os que têm ouro têm muito', gold: [0.2, 2.2], heart: 0.8, skill: 5 },
  HILL: { label: 'No alto da colina: longe de todos, onde ninguém pensou em procurar um coração', gold: [0.4, 1], heart: 2.2, skill: 0 },
} as const;
type Field = keyof typeof FIELDS;

export function scarecrows(prizeAvailable: number, step: number): MissionDefinition {
  return {
    key: 'pardon',
    origin: ORIGIN,
    name: 'O Campo dos Espantalhos',
    description:
      'Ouro escondido entre centenas de espantalhos e quatro corações negros. Quem acha um coração joga no barril de um rival e o tira da disputa. Quem guardar mais ouro ganha um poder que só será revelado na mesa redonda.',
    prizeAvailable,
    effects: [],
    play(ctx) {
      ctx.say('Centenas de espantalhos no campo. Uns guardam ouro; quatro guardam um coração negro. O prêmio de quem juntar mais ouro só vai ser revelado na mesa redonda.');
      const banked = new Map<string, number>();
      const inGame = new Set(ctx.players.map((p) => p.id));
      const piece = prizeAvailable / ctx.players.length / 2;
      const add = (p: SimPlayer, amount: number) => banked.set(p.id, (banked.get(p.id) ?? 0) + amount);

      const human = ctx.players.find((p) => ctx.isHuman(p));
      const field: Field | undefined = human
        ? (ctx.ask({
            id: 'scarecrow-field',
            prompt: 'O campo tem três cantos. Onde você começa a procurar?',
            playerIds: [],
            options: (Object.keys(FIELDS) as Field[]).map((id) => ({ id, label: FIELDS[id].label })),
          }) as Field)
        : undefined;

      const search = (round: number) => {
        for (const p of ctx.players) {
          if (!inGame.has(p.id)) continue;
          const mine = ctx.isHuman(p) && field ? FIELDS[field] : undefined;
          if (!ctx.attempt(p, 50 + round * 5 - (mine?.skill ?? 0))) continue;
          const [low, high] = mine?.gold ?? [0.6, 1.4];
          add(p, roundMoney(piece * (low + ctx.rng() * (high - low)), step));
        }
      };

      search(0);
      ctx.chatter(1);

      // Os corações negros: cada um tira um rival da disputa pelo poder (o ouro dele continua no pote).
      const hearts = Math.min(4, Math.max(1, Math.floor(ctx.players.length / 3)));
      const finders = ctx.pick(hearts, (p) => (p.traits.skill + p.traits.insight / 2 + 10) * (ctx.isHuman(p) && field ? FIELDS[field].heart : 1));
      for (const finder of finders) {
        if (!inGame.has(finder.id)) {
          ctx.say('{user} achou um coração negro, mas já estava fora da disputa. Sobrou só a frustração.', [finder]);
          continue;
        }
        const rivals = ctx.players.filter((p) => p.id !== finder.id && inGame.has(p.id));
        if (!rivals.length) break;
        const target = ctx.isHuman(finder)
          ? ctx.askPerson({ id: 'scarecrow-heart', prompt: 'Você achou um coração negro! Em qual barril você joga? Quem receber o coração sai da disputa pelo poder.', playerIds: [] }, rivals)
          : heartTarget(ctx, finder, rivals, banked, prizeAvailable);
        inGame.delete(target.id);
        ctx.say('{user} achou um coração negro e jogou no barril de {user1}: {user1} está fora da disputa.', [finder, target]);
        ctx.matrix.adjust(target.id, finder.id, { hatred: 12, trust: -10, liking: -8 });
      }

      search(1);
      const total = Math.min(prizeAvailable, [...banked.values()].reduce((a, b) => a + b, 0));
      const contenders = ctx.players.filter((p) => inGame.has(p.id));
      const winner = top(contenders.length ? contenders : ctx.players, (p) => (banked.get(p.id) ?? 0) + ctx.rng(), 1)[0];
      ctx.say(`Fim da colheita: ${ctx.money(total)} para o prêmio. Quem guardou mais ouro? O castelo só vai saber na mesa redonda.`);
      ctx.secret('Só quem assiste sabe: {user} guardou mais ouro e terá o Poder do Perdão na mesa redonda de hoje.', [winner]);
      ctx.twists.pardonId = winner.id;
      return { prizeEarned: total, shieldIds: [] };
    },
  };
}

/** Em quem um personagem joga o coração: em quem lidera o ouro, em quem ele desconfia ou de quem não gosta. */
function heartTarget(ctx: MissionContext, finder: SimPlayer, rivals: readonly SimPlayer[], banked: ReadonlyMap<string, number>, prize: number): SimPlayer {
  return ctx.pick(1, (p) => {
    const rel = ctx.matrix.get(finder.id, p.id);
    return ((banked.get(p.id) ?? 0) / prize) * 400 + (100 - rel.trust) * 0.6 + rel.hatred * 0.5 + 5;
  }, rivals)[0];
}

/** Missão do perdão nos EUA (dólar) e numa temporada britânica (libra, valores menores). */
export const PARDON_MISSION_US = scarecrows(20000, 250);
export const PARDON_MISSION_UK = scarecrows(10000, 50);
