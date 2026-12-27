import { cx } from '../../../lib/cx';
import { Face, FitLine, nameLines } from './storyParts';
import type { TrailEvent, TrailStep } from './trail';
import styles from './TrailScene.module.css';

/**
 * Ordem cronológica da temporada (versão simples das artes, com a paleta da final). Medidas em px da arte (540×960):
 * o título no alto e, embaixo, a trilha: cada ponto (o início, os dias, a Mesa Final, a Grande Final) com um
 * losango na linha e os acontecimentos dele, um por linha (o retrato ao lado do nome e do que aconteceu).
 * Para caber tudo, a trilha se divide em até três colunas e diminui junto; com pouca coisa, cresce.
 */

/** Largura livre (a arte tem 540 e o palco 30 de margem de cada lado). */
const AREA_WIDTH = 480;
/** Altura livre do palco da versão simples: 960 menos as faixas do Instagram (110 em cima e 116 embaixo). */
const STAGE_HEIGHT = 734;
/** Título, nome da temporada e filete. */
const HEADING_HEIGHT = 74;
/** Entre o título e a trilha. */
const HEADING_GAP = 20;
/** Folga para a exportação (na imagem as medidas podem sair um pouco maiores que na tela). */
const SLACK = 12;
/** Altura livre para a trilha. */
export const TRAIL_HEIGHT = STAGE_HEIGHT - HEADING_HEIGHT - HEADING_GAP - SLACK;

/** Largura do retrato 'sm' (a arte o reduz para a trilha). */
const FACE_WIDTH = 76;
/** Um acontecimento em tamanho 1: o retrato (32×46) ao lado do texto, que vem em linhas de altura fixa. */
const ENTRY = { photo: 32, height: 46, gap: 6, textGap: 8 };
const LINE = { name: 16, action: 13, detail: 13, gap: 1 };
/** Um ponto da trilha: o losango e o nome em cima; os acontecimentos recuados, à direita da linha. */
const STEP = { head: 16, headGap: 6, gap: 14, indent: 17 };
/** Da borda da coluna até o texto. */
const TEXT_LEFT = STEP.indent + ENTRY.photo + ENTRY.textGap;
/** Coluna mais estreita aceita em tamanho 1 (o maior rótulo, "Assassinado(a)", ainda cabe inteiro). */
const MIN_COLUMN = TEXT_LEFT + 98;
/** Coluna mais larga em tamanho 1: com poucas colunas a trilha fica no meio, sem esticar. */
const MAX_COLUMN = 230;
const COLUMN_GAP = 18;
const MAX_COLUMNS = 3;
/** Com poucos acontecimentos, a trilha cresce até esse tamanho. */
const MAX_SCALE = 1.5;
/** Ganho mínimo de tamanho para valer uma coluna a mais. */
const COLUMN_GAIN = 1.04;
/**
 * Letras do nome por px de largura do texto: um nome encolhe até ~90% da fonte para caber;
 * passando disso, vai em duas linhas (nomes têm ~6,9px por letra na fonte de 13px).
 */
const NAME_LETTERS_PER_PX = 1 / (6.9 * 0.9);

type Tone = 'traitor' | 'murder' | 'banish' | 'shield' | 'crown' | 'faithful' | 'muted';

interface EntryText {
  action: string;
  tone: Tone;
  detail?: string;
  detailTone?: Tone;
}

/** "era Traidor(a)" / "era Fiel", com a cor do papel. */
function roleDetail(role: TrailEvent['role'], prefix = 'era '): Pick<EntryText, 'detail' | 'detailTone'> {
  if (!role) return { detail: 'não revelou o papel', detailTone: 'muted' };
  return role === 'TRAITOR' ? { detail: `${prefix}Traidor(a)`, detailTone: 'traitor' } : { detail: `${prefix}Fiel`, detailTone: 'faithful' };
}

/** O que a linha do acontecimento diz embaixo do nome (o que aconteceu, curto, e um detalhe). */
export function entryText(event: TrailEvent): EntryText {
  switch (event.kind) {
    case 'TRAITOR':
      return { action: 'Traidor(a)', tone: 'traitor', detail: 'original', detailTone: 'muted' };
    case 'RECRUITED':
      return { action: 'Recrutado(a)', tone: 'traitor', detail: event.ultimatum ? 'aceitou o ultimato' : 'virou Traidor(a)', detailTone: 'muted' };
    case 'DECLINED':
      return { action: 'Rejeitou', tone: 'faithful', detail: 'o convite para trair', detailTone: 'muted' };
    case 'MURDERED':
      return { action: 'Assassinado(a)', tone: 'murder', ...(event.ultimatum && { detail: 'recusou o ultimato', detailTone: 'muted' as const }) };
    case 'SAVED':
      return { action: 'Salvo(a)', tone: 'shield', detail: 'pelo escudo', detailTone: 'muted' };
    case 'BANISHED':
      return { action: 'Banido(a)', tone: 'banish', ...roleDetail(event.role) };
    case 'WITHDRAWN':
      return { action: 'Deixou o jogo', tone: 'muted', ...roleDetail(event.role) };
    case 'WINNER':
      return { action: 'Venceu', tone: 'crown', ...roleDetail(event.role, '') };
    case 'FINALIST':
      return { action: 'Finalista', tone: 'muted', detail: event.role === 'TRAITOR' ? 'Traidor(a) · sem prêmio' : 'Fiel · sem prêmio', detailTone: 'muted' };
  }
}

/** Altura de um acontecimento: a do retrato ou a das linhas de texto (o nome pode ir em duas). */
function entryHeight(event: TrailEvent, nameMax: number): number {
  const lines = nameLines(event.player.name, nameMax).length;
  const detail = entryText(event).detail ? LINE.gap + LINE.detail : 0;
  return Math.max(ENTRY.height, lines * LINE.name + (lines - 1) * LINE.gap + LINE.gap + LINE.action + detail);
}

/** Altura de um ponto da trilha em tamanho 1. */
export function stepHeight(step: TrailStep, nameMax = Infinity): number {
  const entries = step.events.reduce((total, e) => total + entryHeight(e, nameMax), 0);
  return STEP.head + STEP.headGap + entries + Math.max(0, step.events.length - 1) * ENTRY.gap;
}

function columnHeight(steps: readonly TrailStep[], nameMax = Infinity): number {
  return steps.reduce((total, s, i) => total + stepHeight(s, nameMax) + (i > 0 ? STEP.gap : 0), 0);
}

/** Todas as formas de dividir os pontos, em ordem, em `count` colunas (nenhuma vazia). */
function splits(steps: readonly TrailStep[], count: number): TrailStep[][][] {
  if (count === 1) return [[[...steps]]];
  const result: TrailStep[][][] = [];
  for (let cut = 1; cut <= steps.length - count + 1; cut++) {
    for (const rest of splits(steps.slice(cut), count - 1)) result.push([steps.slice(0, cut), ...rest]);
  }
  return result;
}

/** A divisão em colunas com a coluna mais alta o mais baixa possível. */
function balanced(steps: readonly TrailStep[], count: number, nameMax: number): { columns: TrailStep[][]; tallest: number } {
  let best = { columns: [[...steps]], tallest: Infinity };
  for (const columns of splits(steps, count)) {
    const tallest = Math.max(...columns.map((c) => columnHeight(c, nameMax)));
    if (tallest < best.tallest) best = { columns, tallest };
  }
  return best;
}

export interface TrailLayout {
  columns: TrailStep[][];
  /** Tamanho da trilha (1 = as medidas de ENTRY e STEP). */
  scale: number;
  /** Largura de cada coluna na arte. */
  width: number;
  /** Altura da coluna mais alta na arte (nunca passa da altura livre). */
  height: number;
  /** Nomes com mais letras que isso vão em duas linhas. */
  nameMax: number;
}

/** Colunas, tamanho e largura para uma quantidade de colunas, com os nomes quebrando a partir de `nameMax` letras. */
function layoutIn(steps: readonly TrailStep[], count: number, height: number, nameMax: number): TrailLayout {
  const { columns, tallest } = balanced(steps, count, nameMax);
  const room = (AREA_WIDTH - (count - 1) * COLUMN_GAP) / count;
  const scale = Math.min(MAX_SCALE, height / Math.max(1, tallest), room / MIN_COLUMN);
  return { columns, scale, width: Math.min(room, MAX_COLUMN * scale), height: tallest * scale, nameMax };
}

/** A trilha em `count` colunas: primeiro sem quebrar nomes, para saber a largura do texto; depois com eles. */
function layoutWith(steps: readonly TrailStep[], count: number, height: number): TrailLayout {
  const first = layoutIn(steps, count, height, Infinity);
  const textWidth = first.width / first.scale - TEXT_LEFT;
  return layoutIn(steps, count, height, Math.floor(textWidth * NAME_LETTERS_PER_PX));
}

/**
 * Em quantas colunas a trilha cabe maior: cada coluna recebe pontos inteiros, em ordem, e a mais alta
 * define o tamanho (pela altura livre); colunas demais deixam o texto estreito (pela largura).
 * Uma coluna a mais só vale se a trilha crescer de verdade. Os nomes que não cabem na largura
 * do texto daquele tamanho vão em duas linhas (e a altura é refeita com eles).
 */
export function trailLayout(steps: readonly TrailStep[], height = TRAIL_HEIGHT): TrailLayout {
  let best = layoutWith(steps, 1, height);
  for (let count = 2; count <= Math.min(MAX_COLUMNS, steps.length); count++) {
    const layout = layoutWith(steps, count, height);
    if (layout.scale > best.scale * COLUMN_GAIN) best = layout;
  }
  return best;
}

function Entry({ event, nameMax }: Readonly<{ event: TrailEvent; nameMax: number }>) {
  const text = entryText(event);
  const [name, rest] = nameLines(event.player.name, nameMax);
  return (
    <div className={styles.entry} style={{ minHeight: ENTRY.height, columnGap: ENTRY.textGap }}>
      {/* caixa de tamanho fixo: o zoom fica só dentro dela */}
      <div className={styles.photo} style={{ width: ENTRY.photo, height: ENTRY.height }}>
        <div style={{ zoom: ENTRY.photo / FACE_WIDTH }}>
          <Face player={event.player} hideName />
        </div>
      </div>
      <div className={styles.text} style={{ rowGap: LINE.gap }}>
        <FitLine className={styles.name} minFont={8}>
          {name}
        </FitLine>
        {rest && (
          <FitLine className={styles.name} minFont={8}>
            {rest}
          </FitLine>
        )}
        <FitLine className={cx(styles.action, styles[text.tone])} minFont={7}>
          {text.action}
        </FitLine>
        {text.detail && (
          <FitLine className={cx(styles.detail, text.detailTone && styles[text.detailTone])} minFont={7}>
            {text.detail}
          </FitLine>
        )}
      </div>
    </div>
  );
}

function Step({ step, nameMax }: Readonly<{ step: TrailStep; nameMax: number }>) {
  return (
    <section className={cx(styles.step, styles[step.kind])}>
      <div className={styles.stepHead} style={{ height: STEP.head }}>
        <span className={styles.node} aria-hidden="true" />
        <FitLine className={styles.stepLabel}>{step.label}</FitLine>
      </div>
      <div className={styles.events} style={{ marginTop: STEP.headGap, paddingLeft: STEP.indent, rowGap: ENTRY.gap }}>
        {step.events.map((e) => (
          <Entry key={`${e.kind}-${e.player.id}`} event={e} nameMax={nameMax} />
        ))}
      </div>
    </section>
  );
}

export function TrailScene({ steps, seasonName }: Readonly<{ steps: TrailStep[]; seasonName: string }>) {
  const { columns, scale, width, nameMax } = trailLayout(steps);
  return (
    <div className={styles.scene} style={{ rowGap: HEADING_GAP }}>
      <header className={styles.heading} style={{ height: HEADING_HEIGHT }}>
        <FitLine className={styles.title}>Ordem cronológica</FitLine>
        <FitLine className={styles.season}>{seasonName}</FitLine>
        <span className={styles.divider} aria-hidden="true" />
      </header>

      {steps.length === 0 ? (
        <p className={styles.empty}>Nada aconteceu ainda.</p>
      ) : (
        <div className={styles.body} style={{ columnGap: COLUMN_GAP }}>
          {columns.map((column) => (
            // a coluna tem o tamanho final; dentro dela, a trilha em tamanho 1 com zoom
            <div key={column[0].key} className={styles.column} style={{ width, height: columnHeight(column, nameMax) * scale }}>
              <div className={styles.steps} style={{ width: width / scale, rowGap: STEP.gap, zoom: scale }}>
                {column.map((step) => (
                  <Step key={step.key} step={step} nameMax={nameMax} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
