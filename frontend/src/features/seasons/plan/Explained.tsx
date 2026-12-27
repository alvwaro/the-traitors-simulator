import type { ReactNode } from 'react';
import styles from './Plan.module.css';

/** O nome de um item com uma linha sobre ele; clicar no nome abre a explicação inteira. */
export function Explained({ name, line, children }: Readonly<{ name: string; line: ReactNode; children: ReactNode }>) {
  return (
    <details className={styles.explained}>
      <summary>
        <span className={styles.name}>{name}</span>
        <span className={styles.meta}>{line}</span>
      </summary>
      <p className={styles.text}>{children}</p>
    </details>
  );
}
