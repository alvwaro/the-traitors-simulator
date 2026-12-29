import { randomUUID } from 'node:crypto';
import type { HostPersona, HostProfile } from '@traitors/shared';
import { requiredText } from './values';

/** Quem apresenta uma temporada: a cópia que fica com ela, ligada à ficha da biblioteca pelo id. */
export interface SeasonHost extends HostProfile {
  id: string;
}

export interface HostProps extends HostProfile {
  id: string;
  createdAt: Date;
  ownerId: string;
}

/** Apresentador(a) salvo(a) na biblioteca: recebe os jogadores e conduz as temporadas ligadas a ele(a). */
export class Host {
  constructor(private readonly props: HostProps) {}

  static create(input: { name: string; ownerId: string; persona: HostPersona; imageUrl?: string | null }): Host {
    const host = new Host({ id: randomUUID(), name: '', imageUrl: input.imageUrl ?? null, persona: input.persona, createdAt: new Date(), ownerId: input.ownerId });
    host.rename(input.name);
    return host;
  }

  get id(): string { return this.props.id; }
  get name(): string { return this.props.name; }
  get ownerId(): string { return this.props.ownerId; }

  rename(name: string): void {
    this.props.name = requiredText(name, 'O nome do(a) apresentador(a) é obrigatório');
  }

  changeImage(imageUrl: string | null): void {
    this.props.imageUrl = imageUrl;
  }

  changePersona(persona: HostPersona): void {
    this.props.persona = persona;
  }

  /** A ficha que vai com a temporada. */
  onAir(): SeasonHost {
    const { id, name, imageUrl, persona } = this.props;
    return { id, name, imageUrl, persona };
  }

  toJSON(): HostProps {
    return { ...this.props };
  }
}
