import { Host } from '../entities';

export interface IHostRepository {
  findById(id: string): Promise<Host | null>;
  /** O(a) apresentador(a) dessa pessoa com esse nome (sem diferenciar maiúsculas). */
  findByName(ownerId: string, name: string): Promise<Host | null>;
  /** Apresentadores de uma pessoa (Minha Área). */
  findAll(ownerId: string): Promise<Host[]>;
  create(host: Host): Promise<void>;
  /** Grava a ficha e a cópia dela nas temporadas que ele(a) apresenta. */
  update(host: Host): Promise<void>;
  /** Tira da biblioteca; as temporadas ficam com a cópia. */
  delete(id: string): Promise<void>;
}
