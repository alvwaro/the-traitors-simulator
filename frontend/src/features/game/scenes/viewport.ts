import { useEffect, useState, type RefObject } from 'react';

/** Leva a tela até a cena, logo abaixo do topo do site (ele fica fixo, e a altura muda com a largura da janela). */
export function goTo(scene: HTMLElement | null) {
  if (!scene) return;
  const top = document.querySelector('header')?.offsetHeight ?? 0;
  scene.style.scrollMarginTop = `${top + 6}px`;
  scene.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
}

/** A cena só se mexe a partir do instante em que aparece na tela: quem ainda está lendo o que vem antes não perde o começo. */
export function useSeen(ref: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(() => !('IntersectionObserver' in globalThis));
  useEffect(() => {
    if (seen || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { rootMargin: '0px 0px -35% 0px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen, ref]);
  return seen;
}
