import { describe, expect, it } from 'vitest';
import {
  arrivalScene,
  blindfoldCue,
  conclaveScene,
  HOST_STYLES,
  HostPersona,
  hostRemark,
  hostStyle,
  selectionScene,
  userSlots,
  type HostLine,
  type HostMoment,
} from '../src';
import { HOST_SCRIPTS, PAUSE_BEHIND } from '../src/hostScripts';

const PERSONAS = Object.values(HostPersona);
const PLAYERS = ['ana', 'bia', 'caio', 'davi', 'eva'];
const SEEDS = Array.from({ length: 40 }, (_, i) => `temporada-${i}`);

/** Todos os textos de um pedaço do roteiro, na ordem. */
function linesIn(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  return Object.values(node as object).flatMap(linesIn);
}

/** Cada marcador tem o seu jogador, na ordem em que aparece. */
function expectTokensToMatch(line: HostLine) {
  expect(userSlots(line.text)).toEqual(line.playerIds.map((_, i) => (i === 0 ? '{user}' : `{user${i}}`)));
  expect(line.text).not.toMatch(/\{(?!user\d*\})/);
}

describe('roteiro dos apresentadores', () => {
  it.each(PERSONAS)('%s: marcação de cena antes, fala entre aspas depois, e só marcadores conhecidos', (persona) => {
    const { arrival, selection, conclave, remarks } = HOST_SCRIPTS[persona];
    const lines = linesIn([arrival, selection, conclave, remarks, PAUSE_BEHIND]);
    expect(lines.length).toBeGreaterThan(100);
    for (const line of lines) {
      expect(line).toMatch(/^[^"]*$|^(?:[^"]+[.!?…] )?"[^"]+"$/);
      expect(line.replace(/\{(?:guest|bold|shy|victim|count|prize)\}/g, '')).not.toMatch(/[{}]/);
      // Cabe numa tela, como legenda.
      expect(line.length).toBeLessThanOrEqual(230);
    }
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('os dois estilos não repetem falas um do outro', () => {
    const [a, b] = PERSONAS.map((p) => linesIn([HOST_SCRIPTS[p].arrival, HOST_SCRIPTS[p].selection, HOST_SCRIPTS[p].conclave, HOST_SCRIPTS[p].remarks]));
    expect(a.filter((line) => b.includes(line))).toEqual([]);
  });

  it('cada estilo se apresenta com falas que se entendem sozinhas', () => {
    expect(HOST_STYLES.map((s) => s.id)).toEqual(PERSONAS);
    for (const style of HOST_STYLES) {
      expect(style.samples.length).toBeGreaterThan(5);
      for (const sample of style.samples) expect(sample).toMatch(/^"[^"{}]+"$/);
      expect(hostStyle(style.id)).toBe(style);
    }
  });
});

describe('a chegada', () => {
  it.each(PERSONAS)('%s: todos são iguais antes de existir a mesa redonda, os Traidores e os Fiéis', (persona) => {
    for (const seed of SEEDS) {
      const lines = arrivalScene({ persona, seed, playerIds: PLAYERS, prize: '£ 120.000' });
      const equal = lines.findIndex((l) => /vocês são todos iguais/i.test(l.text));
      const table = lines.findIndex((l) => l.text.includes('mesa redonda') && /Traidores/.test(l.text) && /Fi[eé]/.test(l.text));
      expect(equal).toBeGreaterThan(3);
      expect(table).toBe(equal + 1);
      expect(lines.filter((l) => l.text.includes('£ 120.000'))).toHaveLength(1);
      lines.forEach(expectTokensToMatch);
      expect(lines.some((l) => l.isPrivate)).toBe(false);
    }
  });

  it('é a mesma cena para a mesma temporada, e outra na temporada seguinte', () => {
    const scene = (seed: string) => arrivalScene({ persona: 'THEATRICAL', seed, playerIds: PLAYERS });
    expect(scene('a')).toEqual(scene('a'));
    expect(new Set(SEEDS.map((seed) => JSON.stringify(scene(seed)))).size).toBeGreaterThan(30);
  });

  it.each(PERSONAS)('%s: mexe com o jogador do usuário, mas nunca conta o que ele fez', (persona) => {
    for (const seed of SEEDS) {
      const lines = arrivalScene({ persona, seed, playerIds: ['bia', 'ana', 'caio'], humanId: 'ana' });
      const named = lines.filter((l) => l.playerIds.length);
      // A primeira pessoa chamada de lado é o usuário; quem se adianta e quem se esconde são os outros dois.
      expect(named[0].playerIds).toEqual(['ana']);
      expect(named[1].playerIds).toEqual(['bia', 'caio']);
      expect(named.slice(1).flatMap((l) => l.playerIds)).not.toContain('ana');
    }
  });

  it('sem jogador do usuário, chama outra pessoa de lado, mesmo com o castelo quase vazio', () => {
    const guestOf = (playerIds: string[]) =>
      arrivalScene({ persona: 'DEADPAN', seed: 'x', playerIds }).filter((l) => l.playerIds.length)[0].playerIds;
    expect(guestOf(['bia', 'ana', 'caio'])).toEqual(['ana']);
    expect(guestOf(['bia', 'caio'])).toEqual(['bia']);
  });

  it('sem teto, o prêmio é o que os jogadores construírem', () => {
    const text = arrivalScene({ persona: 'DEADPAN', seed: 'x', playerIds: PLAYERS, prize: null }).map((l) => l.text).join(' ');
    expect(text).toContain('Depende das missões');
    expect(text).toContain('5');
  });
});

describe('a escolha dos Traidores', () => {
  it.each(PERSONAS)('%s: as vendas fecham a primeira parte e caem na abertura da última', (persona) => {
    for (const seed of SEEDS) {
      const { before, steps, pause, passed, after } = selectionScene({ persona, seed, playerIds: PLAYERS });
      expect(before.map((l) => blindfoldCue(l.text))).toEqual([...before.slice(1).map(() => null), 'ON']);
      expect(steps.map((l) => blindfoldCue(l.text))).toEqual([null, null, null]);
      expect(after.map((l) => blindfoldCue(l.text))).toEqual(['OFF', ...after.slice(1).map(() => null)]);
      expect([pause, passed]).toEqual([[], []]);
      [...before, ...steps, ...after].forEach(expectTokensToMatch);
    }
  });

  it('os passos param atrás do jogador do usuário, e só ele percebe', () => {
    for (const seed of SEEDS) {
      const { before, pause, passed } = selectionScene({ persona: 'DEADPAN', seed, playerIds: PLAYERS, humanId: 'caio' });
      expect(pause).toHaveLength(2);
      expect(passed).toHaveLength(1);
      for (const line of [...pause, ...passed]) expect(line).toMatchObject({ playerIds: ['caio'], isPrivate: true });
      expect(pause[0].text).toContain('{user}');
      expect(before.flatMap((l) => l.playerIds)).not.toContain('caio');
    }
  });

  it('na torre, o cumprimento muda quando o Traidor está só', () => {
    const [together, alone] = [3, 1].map((traitors) => conclaveScene({ persona: 'THEATRICAL', seed: 'x', traitors }).map((l) => l.text));
    expect(together).toHaveLength(3);
    expect(alone).toHaveLength(3);
    expect(alone[1]).toContain('Só você?');
    expect(together[1]).not.toContain('Só você?');
  });
});

describe('depois da abertura', () => {
  const moments = Object.keys(HOST_SCRIPTS.THEATRICAL.remarks) as HostMoment[];

  it.each(PERSONAS)('%s: passa por todas as variações de um momento antes de repetir', (persona) => {
    for (const moment of moments) {
      const size = HOST_SCRIPTS[persona].remarks[moment].length;
      const lines = Array.from({ length: size }, (_, i) => hostRemark({ persona, seed: 'x', moment, turn: 2 + i, victimId: 'ana', count: 4 }));
      expect(new Set(lines.map((l) => l.text)).size).toBe(size);
      lines.forEach(expectTokensToMatch);
      expect(hostRemark({ persona, seed: 'x', moment, turn: 2 + size, victimId: 'ana', count: 4 })).toEqual(lines[0]);
    }
  });

  it('cita quem morreu', () => {
    const line = hostRemark({ persona: 'DEADPAN', seed: 'x', moment: 'MURDER', turn: 2, victimId: 'ana' });
    expect(line.playerIds).toEqual(['ana']);
    expect(line.text).toContain('{user}');
  });
});
