import { useState } from 'react';
import { PortraitGrid } from '../../../components/player/PortraitGrid';
import { Input } from '../../../components/ui/Form';
import { EmptyState } from '../../../components/ui/States';
import { plain } from '../../../lib/text';
import styles from '../pages/Seasons.module.css';

interface Pickable {
  id: string;
  name: string;
  imageUrl: string | null;
}

/** Personagens da biblioteca para escolher, com uma busca pelo nome (a biblioteca pode ter centenas). */
export function LibraryPicker<T extends Pickable>({ items, selectedIds, onToggle }: Readonly<{ items: readonly T[]; selectedIds: string[]; onToggle: (id: string) => void }>) {
  const [query, setQuery] = useState('');
  const wanted = plain(query.trim());
  const shown = wanted ? items.filter((c) => plain(c.name).includes(wanted)) : [...items];
  return (
    <div className={styles.formStack}>
      <div className={styles.searchRow}>
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar pelo nome" aria-label="Buscar personagem pelo nome" />
        <span className={styles.summary} aria-live="polite">
          {wanted ? `${shown.length} de ${items.length}` : `${items.length} personagens`}
        </span>
      </div>
      {shown.length ? <PortraitGrid items={shown} size="sm" selectedIds={selectedIds} onToggle={onToggle} /> : <EmptyState title="Ninguém com esse nome" />}
    </div>
  );
}
