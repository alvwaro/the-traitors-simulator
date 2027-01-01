import { screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { FakeApi, type Snapshot } from './fakeApi';
import { renderApp, settled } from './render';

/** Abre a temporada na tela. */
export async function open(snapshot: Snapshot, path = '') {
  const api = new FakeApi();
  api.snapshot = snapshot;
  const view = renderApp(`/temporadas/${snapshot.details.id}${path}`, api);
  await settled();
  return { ...view, api };
}

/** A barra da história contada aos poucos. */
export const bar = () => screen.queryByRole('group', { name: 'Avançar na história' });
export const counter = () => bar()?.textContent?.match(/^\d+ de \d+/)?.[0];
export const next = () => within(bar()!).getByRole('button', { name: 'Próximo' });
export const all = () => within(bar()!).getByRole('button', { name: 'Mostrar tudo' });

export const scene = (name: string) => screen.getByRole('region', { name });
/** O quadro em cima da legenda (é desenho: não existe para o leitor de tela). */
export const picture = (name: string) => scene(name).querySelector<HTMLElement>('.picture')!;
export const subtitle = (name: string) => scene(name).querySelector<HTMLElement>('.subtitle')!;

/** Troca a rolagem da página (que o jsdom não tem) por uma espiã. */
export async function watchingScroll(check: (scrollIntoView: ReturnType<typeof vi.fn>) => Promise<void>) {
  const scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  try {
    await check(scrollIntoView);
  } finally {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  }
}

/** Um IntersectionObserver de mentira: nada está à vista até o teste mandar. */
export async function outOfSight(check: (appear: () => void) => Promise<void>) {
  const watching = new Map<Element, IntersectionObserverCallback>();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private target?: Element;
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.target = target;
        watching.set(target, this.callback);
      }
      disconnect() {
        watching.delete(this.target!);
      }
    },
  );
  const report = (isIntersecting: boolean) => {
    for (const callback of watching.values()) callback([{ isIntersecting } as IntersectionObserverEntry], null as never);
  };
  try {
    report(false);
    await check(() => {
      report(false);
      report(true);
    });
  } finally {
    vi.unstubAllGlobals();
  }
}
