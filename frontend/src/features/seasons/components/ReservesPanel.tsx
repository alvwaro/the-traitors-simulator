import { useState } from 'react';
import { useServices } from '../../../app/services';
import { PortraitGrid, toggleIn } from '../../../components/player/PortraitGrid';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { Panel } from '../../../components/ui/Panel';
import { EmptyState, ErrorState, Loading } from '../../../components/ui/States';
import { MAX_RESERVES } from '../../../domain/rules';
import { useResource } from '../../../hooks/useResource';
import { fireAndForget } from '../../../lib/async';
import styles from '../pages/Seasons.module.css';
import { LibraryPicker } from './LibraryPicker';

interface ReservesPanelProps {
  value: readonly string[];
  /** Quem já está no elenco não pode entrar depois. */
  castIds: ReadonlySet<string | null>;
  /** Guarda o banco; devolve se deu certo. */
  onSave: (ids: string[]) => boolean | Promise<boolean>;
}

/** Convidado Surpresa: o banco de personagens de onde sai quem entra no meio da temporada. */
export function ReservesPanel({ value, castIds, onSave }: Readonly<ReservesPanelProps>) {
  const { characters } = useServices();
  const library = useResource(() => characters.list(), []);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const available = library.data?.filter((c) => !castIds.has(c.id)) ?? [];
  const bank = available.filter((c) => value.includes(c.id));
  const close = () => setPicked(null);

  async function save() {
    setSaving(true);
    try {
      if (await onSave(picked ?? [])) close();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title="Banco de personagens"
      actions={
        <Button type="button" variant="ghost" size="sm" disabled={!library.data} onClick={() => setPicked(bank.map((c) => c.id))}>
          Escolher personagens
        </Button>
      }
    >
      <div className={styles.formStack}>
        <p className={styles.summary}>Quem está aqui não começa no castelo: o Convidado Surpresa é sorteado deste banco no meio da temporada.</p>
        {library.error && <ErrorState error={library.error} onRetry={library.reload} />}
        {!library.data && !library.error && <Loading label="Abrindo a galeria" />}
        {library.data && (bank.length ? <PortraitGrid items={bank} size="sm" /> : <EmptyState title="O banco está vazio">Sem ninguém no banco, ninguém entra no meio do jogo.</EmptyState>)}
      </div>
      <Modal
        open={picked !== null}
        wide
        title="Banco de personagens"
        onClose={close}
        footer={
          <Button type="button" pending={saving} disabled={(picked?.length ?? 0) > MAX_RESERVES} onClick={fireAndForget(save)}>
            {(picked?.length ?? 0) > MAX_RESERVES ? `Máximo de ${MAX_RESERVES}` : `Guardar banco (${picked?.length ?? 0})`}
          </Button>
        }
      >
        {available.length ? (
          <LibraryPicker items={available} selectedIds={picked ?? []} onToggle={(id) => setPicked((list) => toggleIn(list ?? [], id))} />
        ) : (
          <EmptyState title="Todos já estão no elenco">Crie mais personagens na biblioteca para montar o banco.</EmptyState>
        )}
      </Modal>
    </Panel>
  );
}
