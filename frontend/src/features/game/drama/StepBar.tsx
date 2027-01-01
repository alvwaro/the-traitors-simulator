import { Button } from '../../../components/ui/Button';
import styles from './Drama.module.css';

interface StepBarProps {
  step: number;
  total: number;
  next: () => void;
  all: () => void;
}

/** A barra de uma história contada aos poucos: o próximo acontecimento, ou o resto de uma vez. */
export function StepBar({ step, total, next, all }: Readonly<StepBarProps>) {
  return (
    <div className={styles.bar} role="group" aria-label="Avançar na história" data-docked>
      <span className={styles.count}>
        {step} de {total}
      </span>
      <Button variant="quiet" size="sm" onClick={all}>
        Mostrar tudo
      </Button>
      <Button onClick={next}>Próximo</Button>
    </div>
  );
}
