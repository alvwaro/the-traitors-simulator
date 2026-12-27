import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Form';
import { Modal } from '../../../components/ui/Modal';
import { EmptyState } from '../../../components/ui/States';
import type { EditionMission } from '../../../domain/models';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { matches, plural } from '../../../lib/text';
import { CatalogRow } from './CatalogRow';
import { missionMeta } from './missionMeta';
import type { MissionCatalog } from './planDraft';
import styles from './Plan.module.css';

interface MissionCatalogProps {
  catalog: MissionCatalog;
  /** Os ids das missões que já estão na temporada. */
  chosen: ReadonlySet<string>;
  currency: string;
  onToggle: (mission: EditionMission) => void;
}

/** Todas as missões do programa, para adicionar uma por uma: a janela continua aberta entre uma e outra. */
export function MissionCatalogModal({ open, onClose, ...props }: Readonly<MissionCatalogProps & { open: boolean; onClose: () => void }>) {
  return (
    <Modal open={open} wide title="Adicionar missão" onClose={onClose} footer={<Button onClick={onClose}>Pronto</Button>}>
      <Catalog {...props} />
    </Modal>
  );
}

function Catalog({ catalog, chosen, currency, onToggle }: Readonly<MissionCatalogProps>) {
  const [query, setQuery] = useState('');
  const [pool, setPool] = useState('');
  // No celular, abrir já com o campo em foco cobriria a lista com o teclado.
  const typing = useMediaQuery('(hover: hover)');

  const groups = catalog.seasons
    .filter((season) => !pool || season.pool === pool)
    .map((season) => ({ ...season, missions: season.missions.filter((m) => matches(`${m.name} ${m.description}`, query)) }))
    .filter((season) => season.missions.length);
  const shown = groups.reduce((n, group) => n + group.missions.length, 0);

  return (
    <div className={styles.catalog}>
      <div className={styles.filters}>
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nome ou descrição"
          aria-label="Buscar missão"
          data-autofocus={typing || undefined}
        />
        <Select value={pool} onChange={(e) => setPool(e.target.value)} aria-label="Mostrar missões de">
          <option value="">Todas as temporadas</option>
          {catalog.seasons.map((season) => (
            <option key={season.pool} value={season.pool}>
              {season.label}
            </option>
          ))}
        </Select>
        <p className={styles.note} aria-live="polite">
          {plural(shown, 'missão', 'missões')}
        </p>
      </div>
      <div className={styles.scroll}>
        {groups.map((group) => (
          <section key={group.pool}>
            <h3 className={styles.groupTitle}>{group.label}</h3>
            <ul className={styles.rows}>
              {group.missions.map((m) => (
                <CatalogRow key={m.id} name={m.name} label={`${m.name} (${m.origin})`} meta={missionMeta(m, currency)} chosen={chosen.has(m.id)} onToggle={() => onToggle(m)}>
                  {m.description}
                </CatalogRow>
              ))}
            </ul>
          </section>
        ))}
        {!shown && <EmptyState title="Nenhuma missão com esse texto">Tente outra palavra ou procure em todas as temporadas.</EmptyState>}
      </div>
    </div>
  );
}
