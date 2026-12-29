import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { cx } from '../../lib/cx';
import styles from './TabNav.module.css';

export interface TabLink {
  to: string;
  label: string;
  /** Só ativa na rota exata (a aba "índice"). */
  end?: boolean;
}

/** Abas de navegação entre sub-rotas (Biblioteca, áreas da página inicial). Na tela estreita elas rolam de lado, com a atual à vista. */
export function TabNav({ tabs, label }: Readonly<{ tabs: readonly TabLink[]; label: string }>) {
  const { pathname } = useLocation();
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const active = bar.current?.querySelector('[aria-current="page"]');
    if (bar.current && active) bar.current.scrollLeft += middleOf(active) - middleOf(bar.current);
  }, [pathname]);

  return (
    <nav ref={bar} className={styles.tabs} aria-label={label}>
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => cx(styles.tab, isActive && styles.active)}>
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}

function middleOf(el: Element): number {
  const { left, width } = el.getBoundingClientRect();
  return left + width / 2;
}
