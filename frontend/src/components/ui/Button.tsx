import type { ButtonHTMLAttributes, Ref } from 'react';
import { cx } from '../../lib/cx';
import styles from './Button.module.css';

type Variant = 'primary' | 'ghost' | 'danger' | 'quiet' | 'bare';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg' | 'square';
  pending?: boolean;
  /** Agora não faz nada, mas continua recebendo o foco: quem usa o teclado não o perde no meio de uma sequência. */
  inactive?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({ variant = 'primary', size = 'md', pending, inactive, disabled, className, onClick, children, ...rest }: Readonly<ButtonProps>) {
  return (
    <button
      type="button"
      className={cx(styles.button, styles[variant], styles[size], pending && styles.pending, className)}
      disabled={disabled || pending}
      aria-disabled={inactive || undefined}
      onClick={inactive ? undefined : onClick}
      {...rest}
    >
      {children}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonProps, 'variant' | 'size' | 'aria-label' | 'title'> {
  /** O que o botão faz: vai para o leitor de tela e para a dica do mouse. */
  label: string;
}

/** Botão só com um ícone. */
export function IconButton({ label, ...rest }: Readonly<IconButtonProps>) {
  return <Button variant="bare" size="square" aria-label={label} title={label} {...rest} />;
}
