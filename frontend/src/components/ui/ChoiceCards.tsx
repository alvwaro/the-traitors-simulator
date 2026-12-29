import { useId, type ReactNode } from 'react';
import { cx } from '../../lib/cx';
import styles from './ChoiceCards.module.css';

export interface Choice<T extends string> {
  value: T;
  title: string;
  /** O que muda escolhendo esta opção. */
  text?: ReactNode;
  /** Ao lado do texto (ex.: o retrato). */
  media?: ReactNode;
}

interface ChoiceCardsProps<T extends string> {
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** Escolha única em cartões. Por baixo são rádios comuns: as setas do teclado trocam a opção. */
export function ChoiceCards<T extends string>({ label, value, choices, onChange, disabled }: Readonly<ChoiceCardsProps<T>>) {
  const name = useId();
  return (
    <fieldset className={styles.group} disabled={disabled}>
      <legend className={styles.legend}>{label}</legend>
      <div className={cx(styles.cards, choices.some((c) => c.media) && styles.withMedia)}>
        {choices.map((choice) => (
          <label key={choice.value} className={cx(styles.card, choice.value === value && styles.on)}>
            <input type="radio" className="visually-hidden" name={name} checked={choice.value === value} onChange={() => onChange(choice.value)} />
            {choice.media}
            <span className={styles.body}>
              <span className={styles.title}>{choice.title}</span>{' '}
              {choice.text && <span className={styles.text}>{choice.text}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
