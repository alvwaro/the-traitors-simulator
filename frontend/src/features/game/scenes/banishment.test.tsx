import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerRole } from '../../../domain/enums';
import type { SimulationEventRecord } from '../../../domain/models';
import { leaving, reduceMotion, timeline, wait } from '../../../test/stage';
import { PEOPLE, renderAtTable, told } from '../../../test/table';
import { BanishmentScene } from './BanishmentScene';

const CAIO = PEOPLE.find((p) => p.name === 'Caio')!;
const ACCUSATION = told('NARRATION', 'Nas últimas palavras, {user} apontou para {user1}: "Não cometam o mesmo erro duas vezes."', 'Caio', 'Ana');
const RIDDLE = told('REVEAL', 'Antes de sair, {user} deixou um recado enigmático que fez todos olharem para {user1}.', 'Caio', 'Ana');

const said = () => leaving()!.querySelector('.lines')!.textContent;
const card = () => leaving()!.querySelector<HTMLElement>('.card')!;
const button = (name: string) => within(leaving()!).queryByRole('button', { name });

/** A saída do Caio (papel null: saiu sem revelar). */
function exit(role: PlayerRole | null, lastWords?: SimulationEventRecord) {
  const onDone = vi.fn();
  renderAtTable(<BanishmentScene banishment={{ player: CAIO, role, lastWords }} onDone={onDone} />);
  return onDone;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a saída de quem a mesa baniu', () => {
  it('o nome, as últimas palavras, o silêncio e só então a carta; no fim, o que a pessoa disse de verdade', () => {
    exit('TRAITOR', RIDDLE);
    expect(leaving()).toHaveAccessibleName('O banimento de Caio');
    expect(within(leaving()!).getByRole('heading', { name: 'Caio foi banido(a)' })).toBeInTheDocument();
    expect(timeline(said, 15)).toEqual([
      [0, ''],
      [2, 'Nas últimas palavras, Caio faz a mesa inteira olhar para Ana.'],
      [5.6, 'E então... o que você é?'],
      [7.8, 'Era um(a) Traidor(a)'],
      [10.2, 'Era um(a) Traidor(a)Antes de sair, Caio deixou um recado enigmático que fez todos olharem para Ana.'],
    ]);
  });

  it('sem últimas palavras, o silêncio vem logo depois do nome', () => {
    exit('FAITHFUL');
    expect(timeline(said, 15)).toEqual([
      [0, ''],
      [2, 'E então... o que você é?'],
      [4.2, 'Era um(a) Fiel'],
    ]);
  });

  it('até a carta virar, nada na página diz o papel: a cena é a mesma para Traidor(a), Fiel e quem sai em segredo', () => {
    const beforeTheCard = (role: PlayerRole | null, lastWords: SimulationEventRecord) => {
      exit(role, lastWords);
      const pages: string[] = [];
      while (card() && !/^Era|^Papel/.test(said())) {
        pages.push(document.body.innerHTML);
        wait(0.1);
      }
      cleanup();
      return pages;
    };
    const traitor = beforeTheCard('TRAITOR', RIDDLE);
    expect(traitor).toHaveLength(78);
    // Nem por texto, nem por tooltip, nem por classe ou ícone.
    expect(traitor.join()).not.toMatch(/tra[ií]dor|traitor|fiel|faithful|segredo|secret/i);
    expect(beforeTheCard('FAITHFUL', ACCUSATION)).toEqual(traitor);
    expect(beforeTheCard(null, ACCUSATION)).toEqual(traitor);
  });

  it.each([
    ['TRAITOR', 'traitor', 'Era um(a) Traidor(a)'],
    ['FAITHFUL', 'faithful', 'Era um(a) Fiel'],
  ] as const)('a carta vira na cor do papel: %s', (role, tone, text) => {
    exit(role);
    wait(4.1);
    expect(card()).not.toHaveClass('turned');
    expect(card().querySelector('.front svg')).not.toBeInTheDocument();
    wait(0.1);
    expect(card()).toHaveClass('turned');
    expect(card().querySelectorAll('.front svg')).toHaveLength(1);
    expect(card().closest('.stage')).toHaveClass(tone);
    expect(within(leaving()!).getByText(text)).toBeInTheDocument();
    // Depois da carta, a pessoa sai de cena.
    expect(card().closest('.stage')).not.toHaveClass('over');
    wait(2.4);
    expect(card().closest('.stage')).toHaveClass('over');
  });

  it('quem sai sem revelar leva a carta fechada, e a cena diz que o papel continua em segredo', () => {
    exit(null, ACCUSATION);
    expect(timeline(said, 15).slice(3)).toEqual([[7.8, 'Papel em segredoSaiu sem revelar se era Traidor(a) ou Fiel. A verdade só aparece no fim do jogo.']]);
    expect(card()).not.toHaveClass('turned');
    expect(card().querySelector('.front svg')).not.toBeInTheDocument();
    expect(card().closest('.stage')).toHaveClass('secret');
    expect(button('Continuar')).toHaveFocus();
  });
});

describe('como a saída anda e termina', () => {
  it.each([
    ['o botão "Pular"', () => fireEvent.click(button('Pular')!)],
    ['a tecla Esc', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['um clique fora', () => fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))],
  ])('%s leva direto ao papel, sem fechar a cena', (_, skip) => {
    const onDone = exit('FAITHFUL', ACCUSATION);
    expect(leaving()).toHaveFocus();
    wait(1);
    skip();
    expect(within(leaving()!).getByText('Era um(a) Fiel')).toBeInTheDocument();
    expect(said()).toContain('"Não cometam o mesmo erro duas vezes."');
    expect(button('Pular')).not.toBeInTheDocument();
    expect(button('Continuar')).toHaveFocus();
    expect(timeline(said, 5)).toHaveLength(1);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(button('Continuar')!);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('no fim, Esc segue em frente', () => {
    const onDone = exit('TRAITOR');
    fireEvent.click(button('Pular')!);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('com movimento reduzido, a cena já abre no resultado', () => {
    reduceMotion();
    exit('TRAITOR', RIDDLE);
    expect(said()).toMatch(/^Era um\(a\) Traidor\(a\).*recado enigmático/);
    expect(card()).toHaveClass('turned');
    expect(button('Pular')).not.toBeInTheDocument();
    expect(button('Continuar')).toHaveFocus();
  });
});
