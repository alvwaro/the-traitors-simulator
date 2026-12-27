import type { ReactNode } from 'react';

interface IconProps {
  size?: number;
  title?: string;
}

function Svg({ size = 16, title, children }: Readonly<IconProps & { children: ReactNode }>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

export function ShieldIcon(props: Readonly<IconProps>) {
  return (
    <Svg {...props}>
      <path d="M12 1.8 20 5v6.2c0 5.2-3.4 9.3-8 11-4.6-1.7-8-5.8-8-11V5l8-3.2Zm0 3.3L7 7.1v4.1c0 3.4 2 6.3 5 7.8V5.1Z" />
    </Svg>
  );
}

export function DaggerIcon(props: Readonly<IconProps>) {
  return (
    <Svg {...props}>
      <path d="M12 1 14 4v11h-4V4l2-3Zm-5 15h10v2h-4v3.2l-1 1.8-1-1.8V18H7v-2Z" />
    </Svg>
  );
}

export function PlusIcon(props: Readonly<IconProps>) {
  return (
    <Svg {...props}>
      <path d="M10.9 4h2.2v6.9H20v2.2h-6.9V20h-2.2v-6.9H4v-2.2h6.9V4Z" />
    </Svg>
  );
}

export function RemoveIcon(props: Readonly<IconProps>) {
  return (
    <Svg {...props}>
      <path d="m6.4 4.8 5.6 5.6 5.6-5.6 1.6 1.6-5.6 5.6 5.6 5.6-1.6 1.6-5.6-5.6-5.6 5.6-1.6-1.6 5.6-5.6-5.6-5.6 1.6-1.6Z" />
    </Svg>
  );
}

export function UpIcon(props: Readonly<IconProps>) {
  return (
    <Svg {...props}>
      <path d="m12 4 7 7-1.6 1.6-4.3-4.3V20h-2.2V8.3l-4.3 4.3L5 11l7-7Z" />
    </Svg>
  );
}

export function DownIcon(props: Readonly<IconProps>) {
  return (
    <Svg {...props}>
      <path d="m12 20-7-7 1.6-1.6 4.3 4.3V4h2.2v11.7l4.3-4.3L19 13l-7 7Z" />
    </Svg>
  );
}

export function CandleIcon(props: Readonly<IconProps>) {
  return (
    <Svg {...props}>
      <path d="M12 2c1.6 1.9 2.4 3.3 2.4 4.5A2.4 2.4 0 0 1 12 9a2.4 2.4 0 0 1-2.4-2.5C9.6 5.3 10.4 3.9 12 2Zm-3 8.5h6V22H9V10.5Z" />
    </Svg>
  );
}
