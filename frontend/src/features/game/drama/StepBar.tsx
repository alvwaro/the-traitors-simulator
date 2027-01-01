import type { ReactNode, Ref } from 'react';
import { Button } from '../../../components/ui/Button';
import styles from './Drama.module.css';

interface DockedBarProps {
  label: string;
  status: string;
  children: ReactNode;
}

/** A barra presa embaixo da tela: onde a história está e o que dá para fazer. */
export function DockedBar({ label, status, children }: Readonly<DockedBarProps>) {
  return (
    <div className={styles.bar} role="group" aria-label={label} data-docked>
      <span className={styles.count}>{status}</span>
      {children}
    </div>
  );
}

interface StepBarProps {
  step: number;
  total: number;
  next: () => void;
  all: () => void;
  nextRef?: Ref<HTMLButtonElement>;
}

/** A barra de uma história contada aos poucos: o próximo acontecimento, ou o resto de uma vez. */
export function StepBar({ step, total, next, all, nextRef }: Readonly<StepBarProps>) {
  return (
    <DockedBar label="Avançar na história" status={`${step} de ${total}`}>
      <Button variant="quiet" size="sm" onClick={all}>
        Mostrar tudo
      </Button>
      <Button ref={nextRef} onClick={next}>
        Próximo
      </Button>
    </DockedBar>
  );
}
