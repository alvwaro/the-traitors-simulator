import { describe, expect, it } from 'vitest';
import { burn, told, vote } from '../test/table';
import { actsOf, type Act } from './acts';
import { beatsOf } from './beats';
import type { SimulationEventRecord } from './models';
import type { Scene } from './scenes';

const debate = told('DIALOGUE', '{user} disse: "Eu não confio em {user1}."', 'Ana', 'Caio');
const calling = told('NARRATION', 'Hora de votar. Um a um, os nomes são escritos e revelados.');
const tie = told('NARRATION', 'Empate entre {user} e {user1}. Cada um faz um último apelo.', 'Ana', 'Caio');
const revealed = told('REVEAL', 'Com 2 voto(s), {user} foi banido(a) e revelou: "Eu sou Fiel." O castelo errou.', 'Caio');
const inSecret = told('NARRATION', 'Com 2 voto(s), {user} foi banido(a). Na reta final não há revelação: {user} deixa a mesa levando o segredo.', 'Caio');
const onlyTheAudience = told('SECRET', 'Só quem assiste sabe: {user} era Traidor(a).', 'Caio');
const lastWords = told('NARRATION', 'Nas últimas palavras, {user} apontou para {user1}: "Não cometam o mesmo erro duas vezes."', 'Caio', 'Ana');
const riddle = told('REVEAL', 'Antes de sair, {user} deixou um recado enigmático que fez todos olharem para {user1}.', 'Caio', 'Ana');
const gossip = told('DIALOGUE', '{user} disse: "Eu vou lembrar do último olhar de {user1}."', 'Bia', 'Caio');
const votes = () => [vote('Ana', 'Caio'), vote('Bia', 'Caio'), vote('Caio', 'Ana')];

const at = (acts: Act[]) => acts.map(({ kind, from, to }) => `${kind} ${from}-${to}`);

describe('os atos da mesa', () => {
  it('são as rodadas de votos e a saída, na ordem da história', () => {
    const story = [debate, calling, ...votes(), tie, vote('Bia', 'Caio'), revealed, gossip, lastWords];
    const acts = actsOf(story, 'ROUND_TABLE');
    expect(at(acts)).toEqual(['VOTES 2-5', 'VOTES 6-7', 'BANISHMENT 7-8']);
    expect(acts[2]).toMatchObject({ event: revealed, secret: false, lastWords });
  });

  it('as últimas palavras são as de quem saiu, e as de um(a) Traidor(a) são outras', () => {
    const exitOf = (...after: SimulationEventRecord[]) => actsOf([revealed, ...after], 'ROUND_TABLE')[0];
    expect(exitOf(riddle)).toMatchObject({ lastWords: riddle });
    expect(exitOf(gossip, { ...lastWords, playerIds: ['Ana', 'Caio'] })).toMatchObject({ lastWords: undefined });
  });

  it('na final, cada rodada tem a sua saída, e a mesa não fica sabendo o papel', () => {
    const story = [calling, ...votes(), inSecret, onlyTheAudience, burn('Ana', true), burn('Bia', false), vote('Ana', 'Bia'), vote('Bia', 'Ana')];
    const acts = actsOf(story, 'ENDGAME_ROUND_TABLE');
    expect(at(acts)).toEqual(['VOTES 1-4', 'BANISHMENT 4-5', 'VOTES 6-8', 'VOTES 8-10']);
    expect(acts[1]).toMatchObject({ secret: true });
  });

  it('só existem à mesa: no velório também se vota, e no café não se bane ninguém', () => {
    for (const phase of ['MISSION', 'BREAKFAST', null] as const) expect(actsOf([...votes(), revealed], phase)).toEqual([]);
  });
});

describe('os passos da história', () => {
  const steps = (story: SimulationEventRecord[], everyLine: boolean, scene: Scene | null = null) =>
    beatsOf(story, { everyLine, scene, acts: actsOf(story, 'ENDGAME_ROUND_TABLE') }).map(({ told: reached, act }) => (act ? `${act.kind} até ${reached}` : reached));

  it('no modo drama, cada acontecimento é um passo, e cada ato também', () => {
    expect(steps([debate, calling, ...votes(), tie, revealed, gossip], true)).toEqual([1, 2, 'VOTES até 5', 6, 'BANISHMENT até 7', 8]);
  });

  it('sem o drama, a história só para nos atos, e o que sobra vem de uma vez', () => {
    expect(steps([debate, calling, ...votes(), tie, revealed, gossip, lastWords], false)).toEqual(['VOTES até 5', 'BANISHMENT até 7', 9]);
    expect(steps([debate, calling], false)).toEqual([]);
  });

  it('se a história termina num ato, ainda falta a passagem para o resto da tela', () => {
    expect(steps([calling, ...votes()], false)).toEqual(['VOTES até 4', 4]);
    expect(steps([calling, ...votes()], true)).toEqual([1, 'VOTES até 4', 4]);
  });

  it('os baús e o perdão seguram a saída: dá tempo de ler o que decidiu', () => {
    const chests = told('NARRATION', 'O empate persistiu entre {user} e {user1}. A decisão vai para os Baús do Acaso.', 'Ana', 'Caio');
    const pardon = told('NARRATION', '{user} guardava o Poder do Perdão, e a mesa prende a respiração.', 'Ana');
    for (const decision of [chests, pardon]) expect(steps([...votes(), decision, revealed], false)).toEqual(['VOTES até 3', 4, 'BANISHMENT até 5', 5]);
    // O que aconteceu antes dos votos não segura nada.
    expect(steps([chests, ...votes(), revealed], false)).toEqual(['VOTES até 4', 'BANISHMENT até 5', 5]);
  });

  it('a revelação da final vem depois do último ato, linha por linha', () => {
    const fire = [burn('Ana', true), burn('Bia', true)];
    const reveal = [told('NARRATION', 'Unanimidade no Fogo da Verdade.'), told('REVEAL', '{user}: "Eu sou Fiel."', 'Ana'), told('REVEAL', '{user}: "Eu sou Fiel."', 'Bia')];
    expect(steps([...fire, ...reveal], false, { kind: 'REVEAL', from: 2, to: 5 })).toEqual(['VOTES até 2', 3, 4, 5]);
  });
});
