import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabNav } from './TabNav';

const TABS = [
  { to: '/a', label: 'Primeira' },
  { to: '/b', label: 'Segunda' },
];

afterEach(() => vi.restoreAllMocks());

describe('abas que não cabem na tela', () => {
  it('a aba atual rola até o meio da barra', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect(this: Element) {
      return (this.tagName === 'NAV' ? { left: 0, width: 300 } : { left: 400, width: 100 }) as DOMRect;
    });
    render(<TabNav tabs={TABS} label="Áreas" />, { wrapper: ({ children }) => <MemoryRouter initialEntries={['/b']}>{children}</MemoryRouter> });
    // O meio da aba (450) vai para o meio da barra (150).
    expect(screen.getByRole('navigation', { name: 'Áreas' }).scrollLeft).toBe(300);
  });

  it('fora das abas, a barra fica onde está', () => {
    render(<TabNav tabs={TABS} label="Áreas" />, { wrapper: ({ children }) => <MemoryRouter initialEntries={['/c']}>{children}</MemoryRouter> });
    expect(screen.getByRole('navigation', { name: 'Áreas' }).scrollLeft).toBe(0);
  });
});
