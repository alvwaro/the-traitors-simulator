import { describe, expect, it } from 'vitest';
import { blindfoldCue, isTruthOpening, roleTold, truthLines, truthOpening } from '../src/index';

const ana = { id: 'ana', role: 'FAITHFUL' } as const;
const bia = { id: 'bia', role: 'TRAITOR' } as const;
const caio = { id: 'caio', role: 'TRAITOR' } as const;
const duda = { id: 'duda', role: 'FAITHFUL' } as const;

describe('a revelação no Fogo da Verdade', () => {
  it('abre com a unanimidade ou, com os últimos dois, sem ninguém para escolher', () => {
    expect(truthOpening(3).text).toMatch(/^Unanimidade no Fogo da Verdade/);
    expect(truthOpening(2).text).toContain('Restam só dois');
    expect(truthOpening(1).text).toContain('Só resta uma pessoa');
    for (const left of [1, 2, 3, 6]) expect(isTruthOpening(truthOpening(left).text)).toBe(true);
    expect(isTruthOpening('O Fogo da Verdade. Restam 4.')).toBe(false);
  });

  it('uma pessoa de cada vez: primeiro quem chegou ao fim, depois os segredos que foram embora', () => {
    const lines = truthLines([ana, bia], [caio, duda]);
    expect(lines.map((l) => [l.playerIds[0], roleTold(l.text)])).toEqual([
      ['ana', { role: 'FAITHFUL', finalist: true }],
      ['bia', { role: 'TRAITOR', finalist: true }],
      ['caio', { role: 'TRAITOR', finalist: false }],
      ['duda', { role: 'FAITHFUL', finalist: false }],
      [undefined, null],
    ]);
    expect(lines[0].text).toBe('{user} revela: "Eu sou Fiel."');
    expect(lines[2].text).toBe('E a dúvida acaba: {user}, banido(a) na reta final, era Traidor(a).');
  });

  it('quem saiu em segredo antes da reta final (temporada manual) também tem o papel contado', () => {
    const [line] = truthLines([], [{ ...caio, early: true }]);
    expect(line.text).toBe('E a dúvida acaba: {user}, banido(a) sem revelar o papel, era Traidor(a).');
    expect(roleTold(line.text)).toEqual({ role: 'TRAITOR', finalist: false });
    expect(blindfoldCue(line.text)).toBeNull();
  });

  it('as outras revelações do jogo não são da cena', () => {
    for (const text of ['{user} era Fiel.', 'O Vidente viu: {user} é Traidor(a).', 'Todos desceram.']) expect(roleTold(text)).toBeNull();
  });

  it('o fim: o prêmio é dos Fiéis ou vai inteiro para a torre', () => {
    const outcome = (...finalists: Parameters<typeof truthLines>[0]) => truthLines(finalists, []).at(-1)!.text;
    expect(outcome(ana, duda)).toBe('Só Fiéis à volta do fogo: o prêmio é dividido entre eles.');
    expect(outcome(ana, bia)).toMatch(/^Um\(a\) Traidor\(a\) chegou ao fim/);
    expect(outcome(bia, caio)).toMatch(/^Traidores chegaram ao fim/);
  });
});
