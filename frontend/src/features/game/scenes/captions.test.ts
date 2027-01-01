import { describe, expect, it } from 'vitest';
import type { SimulationEventKind } from '../../../domain/enums';
import { renderEvent } from '../../../domain/events';
import type { Player, SimulationEventRecord } from '../../../domain/models';
import type { ConversationPart } from '../../../domain/phrases';
import type { SceneKind } from '../../../domain/scenes';
import { captionOf, PAUSE, type Cue } from './captions';
import { FIRST_GUEST, HUSH, MISSING, NEXT_GUEST } from './timing';

const cast = new Map(['Ana', 'Bia', 'Caio'].map((name) => [name, { id: name, name } as Player]));
const plain = (parts: readonly ConversationPart[]) => parts.map((p) => (p.kind === 'text' ? p.text : p.player.name)).join('');
const read = (cues: readonly Cue[]) => cues.map(({ parts, at }) => [plain(parts), Number(at.toFixed(2))]);

function caption(scene: SceneKind, kind: SimulationEventKind, text: string, playerIds: string[] = [], persona?: 'THEATRICAL' | 'DEADPAN') {
  return captionOf(scene, renderEvent({ kind, text, playerIds, tone: null } as unknown as SimulationEventRecord, cast), persona);
}

describe('a legenda no ritmo da imagem', () => {
  it('quem apresenta: a marcação de cena e, depois dela, a fala frase a frase, com a pausa do seu estilo', () => {
    const text = 'Sorri. "Boa noite, {user}. Sente-se."';
    const { action, speech } = caption('SELECTION', 'HOST', text, ['Ana']);
    expect(read(action)).toEqual([['Sorri. ', 0]]);
    expect(speech.map((c) => plain(c.parts))).toEqual(['Boa noite, Ana.', ' Sente-se.']);
    expect(speech[0].at).toBeGreaterThan(0);
    const wait = ([a, b]: Cue[]) => b.at - a.at;
    const dry = caption('SELECTION', 'HOST', text, ['Ana'], 'DEADPAN').speech;
    expect(wait(dry) - wait(speech)).toBeCloseTo(PAUSE.DEADPAN - PAUSE.THEATRICAL);
    // No café e no fogo, quem apresenta fala do mesmo jeito.
    expect(caption('BREAKFAST', 'HOST', text, ['Ana'])).toEqual({ action, speech });
  });

  it('no café, cada nome aparece quando a pessoa surge à porta; a pergunta da mesa vem depois do último', () => {
    const { action, speech } = caption('BREAKFAST', 'NARRATION', 'Os primeiros a descer: {user}, {user1} e {user2}. Mais alguém vem?', ['Ana', 'Bia', 'Caio']);
    const at = (guest: number) => Number((FIRST_GUEST + guest * NEXT_GUEST).toFixed(2));
    expect(read(action)).toEqual([
      ['Os primeiros a descer: ', 0],
      ['Ana', at(0)],
      [', Bia', at(1)],
      [' e Caio.', at(2)],
      [' Mais alguém vem?', expect.any(Number)],
    ]);
    expect(action.at(-1)!.at).toBeGreaterThan(at(2));
    expect(speech).toEqual([]);
    // Uma frase que começa pelo nome entra com ele, inteira.
    expect(read(caption('BREAKFAST', 'NARRATION', '{user} entra devagar, contando as cadeiras.', ['Ana']).action)).toEqual([['Ana entra devagar, contando as cadeiras.', at(0)]]);
  });

  it('a notícia: a porta que não abre mais e, só depois do silêncio, quem não vem', () => {
    const { action } = caption('BREAKFAST', 'MURDER', 'A porta não abre mais. {user} não vem: foi assassinado(a) pelos Traidores.', ['Bia']);
    expect(read(action)).toEqual([
      ['A porta não abre mais.', 0],
      [' Bia não vem: foi assassinado(a) pelos Traidores.', MISSING],
    ]);
  });

  it('em volta do fogo, o papel só vem depois do silêncio: dito pelo finalista ou contado de quem já saiu', () => {
    const said = caption('REVEAL', 'REVEAL', '{user} revela: "Eu sou Traidor(a)."', ['Ana']);
    expect(read(said.action)).toEqual([['Ana revela: ', 0]]);
    expect(read(said.speech)).toEqual([['Eu sou Traidor(a).', HUSH]]);
    expect(said).toMatchObject({ role: 'TRAITOR' });
    expect(said.unquoted).toBeUndefined();

    const told = caption('REVEAL', 'REVEAL', 'E a dúvida acaba: {user}, banido(a) na reta final, era Fiel.', ['Bia']);
    expect(read(told.action)).toEqual([['E a dúvida acaba: Bia, banido(a) na reta final, era', 0]]);
    expect(read(told.speech)).toEqual([['Fiel.', HUSH]]);
    expect(told).toMatchObject({ role: 'FAITHFUL', unquoted: true });
  });

  it('o resto da narração entra frase a frase', () => {
    const { action, speech } = caption('REVEAL', 'NARRATION', 'Unanimidade no Fogo da Verdade. O jogo acabou.');
    expect(action.map((c) => plain(c.parts))).toEqual(['Unanimidade no Fogo da Verdade.', ' O jogo acabou.']);
    expect(action[1].at).toBeGreaterThan(action[0].at);
    expect(speech).toEqual([]);
  });
});
