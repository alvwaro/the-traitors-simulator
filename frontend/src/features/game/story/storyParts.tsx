import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import { config } from '../../../config/env';
import type { Player } from '../../../domain/models';
import { cx } from '../../../lib/cx';
import styles from './StoryCard.module.css';

// Peças das artes do Instagram usadas por mais de uma cena (o cartão principal e os Baús do Acaso).

/**
 * Fotos de outros sites passam pelo proxy do backend: sem isso o navegador
 * não deixa transformar a arte em imagem (CORS).
 */
export function sameOrigin(url: string | null): string | null {
  if (!url || !/^https?:\/\//i.test(url) || url.startsWith(window.location.origin)) return url;
  return `${config.apiBaseUrl}/image-proxy?url=${encodeURIComponent(url)}`;
}

/** Retrato da arte: a foto pelo proxy, carregada na hora (sem foto, as iniciais). */
export function Face({ player, size = 'sm', hideName }: Readonly<{ player: Player; size?: 'xs' | 'sm' | 'md' | 'lg'; hideName?: boolean }>) {
  return <Portrait name={player.name} imageUrl={sameOrigin(player.imageUrl)} status={player.status} size={size} hideName={hideName} eager />;
}

/** Nomes maiores que isso vão em duas linhas (quebrando num espaço). */
const NAME_ONE_LINE_MAX = 18;

/**
 * O nome em uma linha ou, se passar de `max` letras e tiver espaço, em duas
 * (quebrando no espaço mais perto do meio).
 */
export function nameLines(name: string, max = NAME_ONE_LINE_MAX): string[] {
  if (name.length <= max || !name.includes(' ')) return [name];
  const middle = name.length / 2;
  let cut = -1;
  for (let i = name.indexOf(' '); i !== -1; i = name.indexOf(' ', i + 1)) {
    if (cut === -1 || Math.abs(i - middle) < Math.abs(cut - middle)) cut = i;
  }
  return [name.slice(0, cut), name.slice(cut + 1)];
}

/** Menor fonte aceita numa linha do anúncio (ainda legível na exportação 2×). */
const MIN_LINE_FONT = 14;

/** Diminui a fonte da linha até o texto caber na largura (sem quebrar). */
function fitLine(line: HTMLElement): void {
  line.style.fontSize = '';
  const min = Number(line.dataset.minFont) || MIN_LINE_FONT;
  let size = Number.parseFloat(getComputedStyle(line).fontSize);
  while (size > min && line.scrollWidth > line.clientWidth) {
    size -= 1;
    line.style.fontSize = `${size}px`;
  }
}

/**
 * Refaz o ajuste de todas as linhas da arte. A exportação chama isto depois de carregar as fontes:
 * medida com a fonte provisória, a linha ficaria larga demais com a fonte final.
 */
export function refitLines(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-fit-line]').forEach(fitLine);
}

/**
 * Uma linha de texto que nunca quebra: a fonte diminui até caber na largura da caixa.
 * Na exportação as alturas medidas na tela ficam fixas; se o texto quebrasse de outro jeito
 * na imagem, as linhas se sobreporiam e sairiam da caixa. Sem quebra, isso não acontece.
 * `minFont`: a menor fonte aceita (padrão 14px), para nomes que não podem ser cortados.
 */
export function FitLine({ className, minFont, children }: Readonly<{ className?: string; minFont?: number; children: ReactNode }>) {
  const ref = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const line = ref.current;
    if (!line) return;
    fitLine(line);
    const refit = () => fitLine(line);
    document.fonts.addEventListener('loadingdone', refit);
    return () => document.fonts.removeEventListener('loadingdone', refit);
  }, [children, minFont]);

  return (
    <p ref={ref} className={cx(styles.fitLine, className)} data-fit-line data-min-font={minFont}>
      {children}
    </p>
  );
}
