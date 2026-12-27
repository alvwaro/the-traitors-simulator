import { Portrait } from '../../../components/player/Portrait';
import { chestColor, chestLabel } from '../../../domain/chests';
import type { Player } from '../../../domain/models';
import { cx } from '../../../lib/cx';
import { ChestArt, chestState } from '../chests/ChestArt';
import type { StoryChest } from './storyScene';
import { Face, FitLine, nameLines } from './storyParts';
import styles from './ChestsScene.module.css';

/**
 * Cena dos Baús do Acaso (no fundo das outras artes, com a paleta da torre). Medidas em px da arte (540×960):
 *  - ninguém escolheu ainda: um quadro com os baús lado a lado e outro, embaixo, com os empatados esperando;
 *  - com escolhas: cada baú num quadro com a foto de quem ficou com ele ao lado e o nome embaixo
 *    (os baús livres com "?", e quem falta continua no quadro de baixo);
 *  - abertos: os escudos, o baú vazio e o banido em destaque.
 */

/** Largura livre (a arte tem 540 e o palco 30 de margem de cada lado). */
const AREA_WIDTH = 480;
/** Altura livre do palco da versão simples: 960 menos as faixas do Instagram (110 em cima e 116 embaixo). */
const STAGE_HEIGHT = 734;
/** Título e filete. */
const HEADING_HEIGHT = 56;
/** As duas folgas da grade da cena (entre o título, os baús e o que vem embaixo). */
const SECTION_GAPS = 2 * 22;
/** O anúncio do banido, embaixo dos baús abertos. */
const VERDICT_HEIGHT = 72;
/** Folga para a exportação (na imagem as medidas podem sair um pouco maiores que na tela). */
const SLACK = 12;
const GAP = { x: 14, y: 16 };
/** Quadro (como nos das outras artes): margem de dentro e o filete. */
const BOX = { padX: 18, padY: 20, border: 1 };
/** Largura útil dentro de um quadro da largura da arte. */
const BOX_INNER = AREA_WIDTH - 2 * (BOX.padX + BOX.border);

/**
 * Um par em tamanho 1, no quadro dele: retrato 'sm' (76×109) e o baú lado a lado com folga entre eles,
 * o nome embaixo (e o resultado, se aberto).
 */
const PAIR = { width: 230, height: 180, outcome: 28, nameLine: 24, maxScale: 1.5 };
/** Um baú sozinho (ninguém escolheu ainda), lado a lado com os outros; até seis por linha. */
const LONE = { width: 124, height: 112, chest: 116, maxScale: 1.3, perRow: 6, gap: 18 };
/** Quem ainda vai escolher: retrato 'sm' e o nome embaixo; até seis por linha. */
const WAITING = { width: 112, photo: 109, nameLine: 18, gap: 12, label: 30, perRow: 6 };

/** Colunas dos pares: até dois numa coluna; de três a seis, duas colunas; depois, três. */
function pairColumns(count: number): number {
  if (count <= 2) return 1;
  return count <= 6 ? 2 : 3;
}

/** Os pares (retrato + baú): colunas e o tamanho para caber tudo na altura dada, sem cortar foto nem nome. */
export function pairLayout(count: number, cellHeight: number, height: number): { columns: number; scale: number } {
  const columns = Math.min(Math.max(1, count), pairColumns(count));
  const rows = Math.ceil(count / columns);
  const byWidth = (AREA_WIDTH - (columns - 1) * GAP.x) / (columns * PAIR.width);
  const byHeight = (height - (rows - 1) * GAP.y) / (rows * cellHeight);
  return { columns, scale: Math.min(PAIR.maxScale, byWidth, byHeight) };
}

/**
 * Baús sozinhos (ninguém escolheu ainda), dentro de um quadro: lado a lado numa linha; passando de seis,
 * linhas equilibradas. `height` é a altura livre para o quadro inteiro.
 */
export function loneLayout(count: number, height: number): { perRow: number; rows: number; scale: number } {
  const rows = Math.max(1, Math.ceil(count / LONE.perRow));
  const perRow = Math.ceil(count / rows);
  const byWidth = (BOX_INNER - (perRow - 1) * LONE.gap) / (perRow * LONE.width);
  const byHeight = (height - 2 * (BOX.padY + BOX.border) - (rows - 1) * GAP.y) / (rows * LONE.height);
  return { perRow, rows, scale: Math.min(LONE.maxScale, byWidth, byHeight) };
}

/** Os empatados que esperam embaixo, num quadro: linhas equilibradas de até seis, cabendo na largura. */
export function waitingLayout(count: number, twoLines: boolean): { perRow: number; scale: number; cellHeight: number; height: number } {
  const rows = Math.max(1, Math.ceil(count / WAITING.perRow));
  const perRow = Math.ceil(count / rows);
  const scale = Math.min(1, (BOX_INNER - (perRow - 1) * WAITING.gap) / (perRow * WAITING.width));
  const cellHeight = WAITING.photo + 8 + (twoLines ? 2 : 1) * WAITING.nameLine;
  const content = WAITING.label + rows * cellHeight * scale + (rows - 1) * WAITING.gap;
  return { perRow, scale, cellHeight, height: content + 2 * (BOX.padY + BOX.border) };
}

const twoLinesFor = (players: readonly (Player | null)[]) => players.some((p) => p && nameLines(p.name).length > 1);

/** O nome numa ou duas linhas que nunca quebram sozinhas: a fonte diminui até caber. */
function Name({ name, className }: Readonly<{ name: string; className: string }>) {
  return (
    <>
      {nameLines(name).map((line, i) => (
        <FitLine key={`${i}-${line}`} className={className} minFont={7}>
          {line}
        </FitLine>
      ))}
    </>
  );
}

/** Ninguém escolheu ainda: os baús lado a lado, num quadro. */
function LoneChests({ chests, height }: Readonly<{ chests: StoryChest[]; height: number }>) {
  const { perRow, scale } = loneLayout(chests.length, height);
  return (
    <div className={styles.box}>
      <div className={styles.grid} style={{ width: perRow * LONE.width * scale + (perRow - 1) * LONE.gap, columnGap: LONE.gap, rowGap: GAP.y }}>
        {chests.map((c) => (
          // caixa de tamanho fixo: o zoom fica só dentro dela (a quebra de linha não muda na exportação)
          <div key={c.chest} className={styles.cell} style={{ width: LONE.width * scale, height: LONE.height * scale }}>
            <div className={styles.lone} style={{ width: LONE.width, height: LONE.height, zoom: scale }}>
              <ChestArt color={chestColor(c.chest).hex} width={LONE.chest} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Cada baú num quadro com a foto de quem ficou com ele ao lado (ou "?", se ainda está livre) e o nome embaixo. */
function Pairs({ chests, opened, height }: Readonly<{ chests: StoryChest[]; opened: boolean; height: number }>) {
  const twoLines = twoLinesFor(chests.map((c) => c.player));
  const cellHeight = PAIR.height + (opened ? PAIR.outcome : 0) + (twoLines ? PAIR.nameLine : 0);
  const { columns, scale } = pairLayout(chests.length, cellHeight, height);
  return (
    <div className={styles.grid} style={{ width: columns * PAIR.width * scale + (columns - 1) * GAP.x, columnGap: GAP.x, rowGap: GAP.y }}>
      {chests.map((c) => (
        <div key={c.chest} className={cx(styles.cell, c.empty && styles.doomed)} style={{ width: PAIR.width * scale, height: cellHeight * scale }}>
          <div className={styles.cellInner} style={{ width: PAIR.width, height: cellHeight, zoom: scale }}>
            <div className={styles.pair}>
              {c.player ? <Face player={c.player} hideName /> : <Portrait name="?" imageUrl={null} mystery size="sm" hideName eager />}
              <ChestArt color={chestColor(c.chest).hex} state={chestState(opened, c.empty)} width={92} />
            </div>
            <div className={styles.name} style={{ height: (twoLines ? 2 : 1) * PAIR.nameLine }}>
              {c.player ? <Name name={c.player.name} className={styles.nameLine} /> : <FitLine className={cx(styles.nameLine, styles.free)}>{chestLabel(c.chest)}</FitLine>}
            </div>
            {opened && <p className={cx(styles.outcome, c.empty ? styles.bad : styles.good)}>{c.empty ? 'Baú vazio · banido(a)' : 'Escudo'}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Os empatados que ainda vão escolher um baú, num quadro embaixo da arte. */
function Waiting({ players }: Readonly<{ players: Player[] }>) {
  const twoLines = twoLinesFor(players);
  const { perRow, scale, cellHeight } = waitingLayout(players.length, twoLines);
  return (
    <div className={cx(styles.box, styles.waiting)}>
      <p className={styles.waitingLabel}>Empatados</p>
      <div className={styles.grid} style={{ width: perRow * WAITING.width * scale + (perRow - 1) * WAITING.gap, columnGap: WAITING.gap, rowGap: WAITING.gap }}>
        {players.map((p) => (
          <div key={p.id} className={styles.cell} style={{ width: WAITING.width * scale, height: cellHeight * scale }}>
            <div className={styles.face} style={{ width: WAITING.width, height: cellHeight, zoom: scale }}>
              <Face player={p} hideName />
              <div className={styles.name} style={{ height: (twoLines ? 2 : 1) * WAITING.nameLine }}>
                <Name name={p.name} className={styles.faceName} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChestsScene({ chests, opened, waiting }: Readonly<{ chests: StoryChest[]; opened: boolean; waiting: Player[] }>) {
  const banished = opened ? chests.find((c) => c.empty)?.player : undefined;
  let bottom = 0;
  if (waiting.length) bottom = waitingLayout(waiting.length, twoLinesFor(waiting)).height;
  else if (banished) bottom = VERDICT_HEIGHT;
  const height = STAGE_HEIGHT - HEADING_HEIGHT - SECTION_GAPS - bottom - SLACK;
  const chosen = chests.some((c) => c.player);

  return (
    <div className={styles.scene}>
      <header className={styles.heading}>
        <FitLine className={styles.title}>OS BAÚS DO ACASO</FitLine>
        <span className={styles.divider} aria-hidden="true" />
      </header>

      {/* os baús e o que vem embaixo deles formam um bloco só, no meio do espaço abaixo do título */}
      <div className={styles.body}>
        {chosen ? <Pairs chests={chests} opened={opened} height={height} /> : <LoneChests chests={chests} height={height} />}
        {waiting.length > 0 && <Waiting players={waiting} />}
        {banished && (
          <div className={styles.verdict}>
            <FitLine className={styles.verdictName}>{banished.name}</FitLine>
            <FitLine className={styles.verdictText}>abriu o baú vazio e foi banido(a)</FitLine>
          </div>
        )}
      </div>
    </div>
  );
}
