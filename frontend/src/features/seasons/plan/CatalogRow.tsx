import type { ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import { cx } from '../../../lib/cx';
import styles from './Plan.module.css';

interface CatalogRowProps {
  name: string;
  /** Nome no botão, para o leitor de tela (quando há itens com o mesmo nome). */
  label?: string;
  meta?: string;
  chosen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** Um item do catálogo. Entra e sai da temporada pelo mesmo botão, sem fechar a janela. */
export function CatalogRow({ name, label = name, meta, chosen, onToggle, children }: Readonly<CatalogRowProps>) {
  const action = chosen ? 'Tirar' : 'Adicionar';
  return (
    <li className={styles.item}>
      <div>
        <p className={cx(styles.name, styles.itemName)}>
          {name} {chosen && <span className={styles.chosen}>Na temporada</span>}
        </p>
        {meta && <p className={styles.meta}>{meta}</p>}
      </div>
      <Button size="sm" variant={chosen ? 'quiet' : 'ghost'} aria-label={`${action} ${label}`} onClick={onToggle}>
        {action}
      </Button>
      <p className={styles.text}>{children}</p>
    </li>
  );
}
