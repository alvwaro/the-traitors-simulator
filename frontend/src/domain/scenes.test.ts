import { truthLines, truthOpening } from '@traitors/shared';
import { describe, expect, it } from 'vitest';
import type { SimulationEventKind } from './enums';
import type { SimulationEventRecord } from './models';
import { arrivalsIn, introLength, isMorningNews, sceneOf } from './scenes';

const story = (...kinds: SimulationEventKind[]) => kinds.map((kind) => ({ kind, text: '', playerIds: [] as string[], tone: null }) as unknown as SimulationEventRecord);
const line = (kind: SimulationEventKind, text: string, playerIds: string[] = [], tone: string | null = null) => ({ kind, text, playerIds, tone }) as unknown as SimulationEventRecord;

describe('as aberturas que quem apresenta conduz', () => {
  it('vão do começo do momento até a última fala, só na chegada e na escolha dos Traidores', () => {
    const arrival = story('NARRATION', 'HOST', 'HOST', 'NARRATION', 'DIALOGUE');
    expect(sceneOf(arrival, 'ARRIVAL')).toEqual({ kind: 'ARRIVAL', from: 0, to: 3 });
    // Os toques no ombro no meio das falas fazem parte da cena; a apresentação dos Traidores na torre, não.
    expect(sceneOf(story('HOST', 'SECRET', 'HOST', 'SECRET'), 'TRAITOR_SELECTION')).toEqual({ kind: 'SELECTION', from: 0, to: 3 });
    for (const phase of ['BREAKFAST', 'ROUND_TABLE', 'FINALE', null] as const) expect(sceneOf(arrival, phase)).toBeNull();
    expect(sceneOf(story('NARRATION', 'DIALOGUE'), 'ARRIVAL')).toBeNull();
  });

  it('a introdução são as falas antes de qualquer outra coisa acontecer', () => {
    expect(introLength(story('HOST', 'HOST', 'NARRATION', 'HOST'))).toBe(2);
    expect(introLength(story('NARRATION', 'HOST'))).toBe(0);
    expect(introLength(story('HOST'))).toBe(1);
    expect(introLength([])).toBe(0);
  });
});

describe('a entrada no café', () => {
  const open = line('NARRATION', 'O café da manhã é servido. A porta do salão se abre, um grupo de cada vez.');
  const first = line('NARRATION', 'Os primeiros a descer: {user} e {user1}.', ['ana', 'bia']);
  const worried = line('NARRATION', '{user} não tira os olhos da porta: {user1} ainda não desceu.', ['ana', 'duda'], 'EMOTION');
  const feigned = line('SECRET', '{user} finge aflição a cada porta. Sabe muito bem quem não vem.', ['bia']);
  const last = line('NARRATION', '{user} abre a porta. Alívio no salão. Mais alguém vem?', ['caio']);
  const murder = line('MURDER', 'A porta não abre mais. {user} não vem: foi assassinado(a) pelos Traidores.', ['duda']);
  const calm = line('NARRATION', 'Todos desceram. Ninguém morreu esta noite... e isso assusta mais do que um corpo.');
  const remark = line('HOST', '"Ninguém morreu. Não se animem."');
  const talk = line('DIALOGUE', '{user} disse: "Eu sabia."', ['ana']);
  const arriving = [open, first, worried, feigned, last];

  it('vai da porta se abrindo até a notícia, com o comentário de quem apresenta', () => {
    expect(sceneOf([...arriving, murder, remark, talk], 'BREAKFAST')).toEqual({ kind: 'BREAKFAST', from: 0, to: 7 });
    expect(sceneOf([...arriving, murder, talk, remark], 'BREAKFAST')).toMatchObject({ to: 6 });
    expect(sceneOf([talk, ...arriving, calm], 'BREAKFAST')).toMatchObject({ from: 1, to: 7 });
  });

  it('a notícia que vem em duas linhas fica inteira: o escudo que só um sabe, o veneno do jantar', () => {
    const shield = line('SECRET', 'Só {user} sabe: os Traidores vieram, mas o escudo segurou a adaga.', ['caio']);
    expect(sceneOf([...arriving, calm, shield, remark, talk], 'BREAKFAST')).toMatchObject({ to: 8 });
    const poison = line('NARRATION', 'No jantar de ontem, {user} aceitou o veneno de {user1}.', ['duda', 'bia']);
    expect(sceneOf([...arriving, murder, poison, talk], 'BREAKFAST')).toMatchObject({ to: 7 });
  });

  it('na manhã dos caixões ninguém entra, e não há cena', () => {
    expect(sceneOf([line('NARRATION', 'Não há café esta manhã. Três caixões esperam no pátio.'), murder], 'BREAKFAST')).toBeNull();
    // Antes da notícia (a história ainda pela metade), também não.
    expect(sceneOf(arriving, 'BREAKFAST')).toBeNull();
  });

  it('quem cada linha põe à porta: só as chegadas, nunca quem espera, quem finge ou quem não vem', () => {
    expect([...arriving, murder, calm].map(arrivalsIn)).toEqual([[], ['ana', 'bia'], [], [], ['caio'], [], []]);
    expect([first, last, murder, calm].map(isMorningNews)).toEqual([false, false, true, true]);
  });
});

describe('a revelação no Fogo da Verdade', () => {
  const told = [truthOpening(2), ...truthLines([{ id: 'ana', role: 'FAITHFUL' }, { id: 'bia', role: 'TRAITOR' }], [])].map((l) => line(l.kind, l.text, l.playerIds));

  it('vai do último fogo até o fim da história, na reta final ou na final da temporada manual', () => {
    const table = [line('NARRATION', 'A última mesa redonda.'), line('VOTE', '{user} → {user1}', ['ana', 'bia'])];
    expect(sceneOf([...table, ...told], 'ENDGAME_ROUND_TABLE')).toEqual({ kind: 'REVEAL', from: 2, to: 6 });
    expect(sceneOf(told, 'FINALE')).toEqual({ kind: 'REVEAL', from: 0, to: 4 });
    expect(sceneOf(table, 'ENDGAME_ROUND_TABLE')).toBeNull();
  });
});
