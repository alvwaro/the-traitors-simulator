import { act, screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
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

/** A barra da rodada de votos que está no palco. */
export const counting = () => screen.queryByRole('group', { name: 'Andamento da votação' });
/** A cena de quem a mesa baniu. */
export const leaving = () => screen.queryByRole('dialog', { name: /^O banimento de/ });

/** Vê de uma vez o que a mesa está mostrando (uma rodada de votos ou a saída de alguém) e segue em frente. */
export async function passAct(user: UserEvent) {
  const shown = within((leaving() ?? counting())!);
  const skip = shown.queryByRole('button', { name: /^(Revelar tudo|Pular)$/ });
  if (skip) await user.click(skip);
  await user.click(shown.getByRole('button', { name: 'Continuar' }));
}

/** Passa por tudo o que a mesa mostra em sequência. */
export async function passActs(user: UserEvent) {
  while (leaving() ?? counting()) await passAct(user);
}

/** Conta de uma vez o resto do momento, com as votações e as saídas no caminho. */
export async function tellAll(user: UserEvent) {
  await passActs(user);
  while (bar()) {
    await user.click(within(bar()!).getByRole('button', { name: /^(Mostrar tudo|Continuar)$/ }));
    await passActs(user);
  }
}

export const scene = (name: string | RegExp) => screen.getByRole('region', { name });
/** O quadro em cima da legenda (é desenho: não existe para o leitor de tela). */
export const picture = (name: string | RegExp) => scene(name).querySelector<HTMLElement>('.picture')!;
export const subtitle = (name: string | RegExp) => scene(name).querySelector<HTMLElement>('.subtitle')!;

const TENTH = 100;
/** Deixa o tempo passar no relógio de mentira do vitest, aos poucos: cada passo de uma cena marca a hora do seguinte. */
export function wait(seconds: number) {
  for (let tenths = Math.round(seconds * 10); tenths > 0; tenths--) act(() => void vi.advanceTimersByTime(TENTH));
}

/** O que a cena diz ao longo do tempo: cada frase, com o segundo em que apareceu. */
export function timeline(say: () => string, seconds: number): [number, string][] {
  const said: [number, string][] = [[0, say()]];
  for (let tenth = 1; tenth <= seconds * 10; tenth++) {
    wait(0.1);
    if (say() !== said.at(-1)![1]) said.push([tenth / 10, say()]);
  }
  return said;
}

/** Quem usa o computador pediu menos movimento. */
export const reduceMotion = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));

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
