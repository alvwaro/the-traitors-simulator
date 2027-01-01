import { PlayerRole } from './enums';
import { LAST_TWO } from './rules';

/**
 * O fim do jogo, em volta do Fogo da Verdade: quem chegou até ali diz quem é, e os banidos que saíram em segredo têm o
 * papel revelado. O motor grava estas linhas; a tela reconhece a cena por elas e, na temporada manual (em que nada é
 * simulado), monta as mesmas.
 */
export interface FinaleLine {
  kind: 'NARRATION' | 'REVEAL';
  text: string;
  playerIds: string[];
}

interface Unmasked {
  id: string;
  role: PlayerRole;
}

interface Banished extends Unmasked {
  /** Saiu sem revelar o papel antes da reta final (só na temporada manual, em que a mesa escolhe). */
  early?: boolean;
}

const ROLE_SAID: Readonly<Record<PlayerRole, string>> = { TRAITOR: 'Traidor(a)', FAITHFUL: 'Fiel' };

/** A linha que abre a revelação: todos quiseram encerrar ou, com os últimos dois, não há mais o que escolher. */
export function truthOpening(finalists: number): FinaleLine {
  const left = finalists === 1 ? 'Só resta uma pessoa' : 'Restam só dois';
  const text =
    finalists > LAST_TWO
      ? 'Unanimidade no Fogo da Verdade. O jogo acabou: hora de revelar quem é quem.'
      : `Fim do jogo. ${left}: não há mais o que escolher, e o fogo se apaga. Hora de revelar quem é quem.`;
  return { kind: 'NARRATION', text, playerIds: [] };
}

export const isTruthOpening = (text: string): boolean => /^(Unanimidade no Fogo da Verdade|Fim do jogo)/.test(text);

/** O que cada finalista diz à volta do fogo. */
const confession = ({ id, role }: Unmasked): FinaleLine => ({ kind: 'REVEAL', text: `{user} revela: "Eu sou ${ROLE_SAID[role]}."`, playerIds: [id] });

/** O segredo que cada banido(a) levou ao sair. */
const afterAll = ({ id, role, early }: Banished): FinaleLine => ({
  kind: 'REVEAL',
  text: `E a dúvida acaba: {user}, banido(a) ${early ? 'sem revelar o papel' : 'na reta final'}, era ${ROLE_SAID[role]}.`,
  playerIds: [id],
});

/** O que uma linha da cena revela: o papel, e se quem o diz é finalista ou se é o segredo de quem já saiu. */
export interface RoleTold {
  role: PlayerRole;
  finalist: boolean;
}

export function roleTold(text: string): RoleTold | null {
  const finalist = text.startsWith('{user} revela: "Eu sou ');
  if (!finalist && !text.startsWith('E a dúvida acaba: {user}, ')) return null;
  const said = text.replace(/\.?"?$/, '');
  return { role: said.endsWith(ROLE_SAID.TRAITOR) ? PlayerRole.TRAITOR : PlayerRole.FAITHFUL, finalist };
}

/** As revelações, uma pessoa de cada vez, e o que elas decidem. */
export function truthLines(finalists: readonly Unmasked[], banished: readonly Banished[]): FinaleLine[] {
  const traitors = finalists.filter((p) => p.role === PlayerRole.TRAITOR).length;
  let outcome = 'Só Fiéis à volta do fogo: o prêmio é dividido entre eles.';
  if (traitors) outcome = `${traitors > 1 ? 'Traidores chegaram' : 'Um(a) Traidor(a) chegou'} ao fim sem ser descoberto(a): o prêmio inteiro vai para a torre.`;
  return [...finalists.map(confession), ...banished.map(afterAll), { kind: 'NARRATION', text: outcome, playerIds: [] }];
}
