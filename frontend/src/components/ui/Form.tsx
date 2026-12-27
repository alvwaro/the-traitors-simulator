import { useId, type ComponentProps, type ReactNode } from 'react';
import { cx } from '../../lib/cx';
import styles from './Form.module.css';

interface FieldProps {
  label: string;
  hint?: ReactNode;
  className?: string;
  children: (id: string) => ReactNode;
}

/** Rótulo + controle; o id é gerado e repassado ao controle. */
export function Field({ label, hint, className, children }: Readonly<FieldProps>) {
  const id = useId();
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children(id)}
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}

// Os controles aceitam ref (React 19): quem usa pode, por exemplo, pôr o foco no campo.
export function Input({ className, ...props }: Readonly<ComponentProps<'input'>>) {
  return <input className={cx(styles.control, className)} {...props} />;
}

export function TextArea({ className, ...props }: Readonly<ComponentProps<'textarea'>>) {
  return <textarea className={cx(styles.control, styles.textarea, className)} {...props} />;
}

export function Select({ className, children, ...props }: Readonly<ComponentProps<'select'>>) {
  return (
    <select className={cx(styles.control, styles.select, className)} {...props}>
      {children}
    </select>
  );
}

interface CheckProps extends Omit<ComponentProps<'input'>, 'type'> {
  label: ReactNode;
  type?: 'checkbox' | 'radio';
}

export function Check({ label, className, type = 'checkbox', ...props }: Readonly<CheckProps>) {
  return (
    <label className={cx(styles.check, className)}>
      <input type={type} {...props} />
      <span>{label}</span>
    </label>
  );
}

interface RangeFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  /** Vem logo depois do número ("%"). */
  unit?: string;
  hint?: ReactNode;
}

/** Controle deslizante com o valor à vista. */
export function RangeField({ label, value, onChange, min, max, step, unit = '', hint }: Readonly<RangeFieldProps>) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={styles.range}>
      <div className={styles.rangeHead}>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        <strong className={styles.rangeValue} aria-hidden="true">
          {value}
          {unit}
        </strong>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={`${value}${unit}`}
        aria-describedby={hint ? hintId : undefined}
      />
      {hint && (
        <p id={hintId} className={styles.rangeHint}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function FormRow({ children }: Readonly<{ children: ReactNode }>) {
  return <div className={styles.row}>{children}</div>;
}
