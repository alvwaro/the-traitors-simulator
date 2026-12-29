import { Host } from '../../domain/entities';
import { HostPersona } from '../../domain/enums';
import { IHostRepository } from '../../domain/repositories';
import { Queryable } from '../database/connection';
import { query, queryOne } from '../database/query';

interface HostRow {
  id: string;
  name: string;
  image_url: string | null;
  persona: HostPersona;
  created_at: Date;
  owner_id: string;
}

const toEntity = (r: HostRow): Host =>
  new Host({ id: r.id, name: r.name, imageUrl: r.image_url, persona: r.persona, createdAt: r.created_at, ownerId: r.owner_id });

export class PgHostRepository implements IHostRepository {
  constructor(private readonly db: Queryable) {}

  findById(id: string): Promise<Host | null> {
    return queryOne(this.db, 'SELECT * FROM hosts WHERE id = $1', [id], toEntity);
  }

  findByName(ownerId: string, name: string): Promise<Host | null> {
    return queryOne(this.db, 'SELECT * FROM hosts WHERE owner_id = $1 AND lower(name) = lower($2)', [ownerId, name.trim()], toEntity);
  }

  async findAll(ownerId: string): Promise<Host[]> {
    const rows = await query<HostRow>(this.db, 'SELECT * FROM hosts WHERE owner_id = $1 ORDER BY lower(name)', [ownerId]);
    return rows.map(toEntity);
  }

  async create(host: Host): Promise<void> {
    const h = host.toJSON();
    await query(this.db, 'INSERT INTO hosts (id, name, image_url, persona, created_at, owner_id) VALUES ($1, $2, $3, $4, $5, $6)', [
      h.id,
      h.name,
      h.imageUrl,
      h.persona,
      h.createdAt,
      h.ownerId,
    ]);
  }

  async update(host: Host): Promise<void> {
    const h = host.toJSON();
    await query(this.db, 'UPDATE hosts SET name = $2, image_url = $3, persona = $4 WHERE id = $1', [h.id, h.name, h.imageUrl, h.persona]);
    await query(this.db, "UPDATE seasons SET host = $2 WHERE host->>'id' = $1", [h.id, JSON.stringify(host.onAir())]);
  }

  async delete(id: string): Promise<void> {
    await query(this.db, 'DELETE FROM hosts WHERE id = $1', [id]);
  }
}
