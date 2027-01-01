/**
 * Leva o foco a um botão, sem rolar a tela, quando chega a vez dele. Só se ninguém o tiver: quem usa o teclado perde o
 * foco quando o botão que apertou some, mas quem está em outra parte da página não é interrompido.
 */
export function claimFocus(element: HTMLElement | null): void {
  const free = !document.activeElement || document.activeElement === document.body;
  if (free) element?.focus({ preventScroll: true });
}
