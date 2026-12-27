/**
 * Chame antes de tirar uma linha: o foco vai para o "tirar" da linha seguinte (ou da anterior e, sem mais nenhuma,
 * para o "adicionar"), em vez de se perder junto com a linha.
 * A lista leva `data-rows`; o botão de tirar, `data-remove`; o de adicionar, `data-add`.
 */
export function focusNextRow(button: HTMLElement): void {
  const list = button.closest('[data-rows]');
  if (!list) return;
  const peers = [...list.querySelectorAll<HTMLElement>('[data-remove]')];
  const at = peers.indexOf(button);
  (peers[at + 1] ?? peers[at - 1] ?? list.querySelector<HTMLElement>('[data-add]'))?.focus();
}
