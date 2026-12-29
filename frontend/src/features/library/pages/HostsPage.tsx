import { hostStyle } from '@traitors/shared';
import { useState, type SubmitEvent } from 'react';
import { useServices } from '../../../app/services';
import { Portrait } from '../../../components/player/Portrait';
import { Button } from '../../../components/ui/Button';
import { ConfirmModal } from '../../../components/ui/Modal';
import { Panel } from '../../../components/ui/Panel';
import { EmptyState, ErrorState, Loading } from '../../../components/ui/States';
import type { Host } from '../../../domain/models';
import { useAction } from '../../../hooks/useAction';
import { useResource } from '../../../hooks/useResource';
import { fireAndForget } from '../../../lib/async';
import { plural } from '../../../lib/text';
import type { HostInput } from '../../../services/api/HostService';
import { draftOf, EMPTY_HOST, inputOf } from '../../hosts/hostDraft';
import { HostFields, quoted } from '../../hosts/HostFields';
import hostStyles from '../../hosts/Hosts.module.css';
import { HostSuggestions } from '../../hosts/HostSuggestions';
import linkStyles from '../components/Library.module.css';
import styles from './LibraryPage.module.css';

/** Apresentadores: quem recebe os jogadores e conduz as temporadas. Ficam separados dos personagens, que jogam. */
export function HostsPage() {
  const { hosts } = useServices();
  const library = useResource(() => hosts.list(), []);
  const [editing, setEditing] = useState<Host | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Host | null>(null);

  const create = useAction((input: HostInput) => hosts.create(input), { success: (h) => `${h.name} entrou para a biblioteca` });
  const update = useAction((id: string, input: HostInput) => hosts.update(id, input), { success: 'Ficha atualizada (inclusive nas temporadas que apresenta)' });
  const remove = useAction(async (id: string) => { await hosts.remove(id); return true; }, { success: 'Ficha removida da biblioteca' });

  if (library.error) return <ErrorState error={library.error} onRetry={library.reload} />;
  if (!library.data) return <Loading />;

  async function handleSubmit(input: HostInput) {
    const saved = editing && editing !== 'new' ? await update.run(editing.id, input) : await create.run(input);
    if (!saved) return;
    setEditing(null);
    library.reload();
  }

  async function handleDelete() {
    if (!deleting) return;
    const ok = !!(await remove.run(deleting.id));
    setDeleting(null);
    if (ok) library.reload();
  }

  if (editing) {
    const initial = editing === 'new' ? null : editing;
    return (
      <Panel title={initial ? `Editar ${initial.name}` : 'Novo(a) apresentador(a)'}>
        <HostForm initial={initial} pending={create.pending || update.pending} onSubmit={handleSubmit} onCancel={() => setEditing(null)} />
      </Panel>
    );
  }

  const list = library.data;
  return (
    <div className={styles.stack}>
      <div>
        <div className={styles.toolbar}>
          <p className={styles.count}>{list.length ? plural(list.length, 'apresentador(a)', 'apresentadores') : 'Ninguém apresenta ainda'}</p>
          <Button onClick={() => setEditing('new')}>Novo(a) apresentador(a)</Button>
        </div>
        <p className={hostStyles.intro}>
          Quem apresenta não joga: recebe os convidados em frente ao castelo, conduz a escolha dos Traidores e comenta os momentos. Escolha quem apresenta cada temporada ao criar ou nas
          configurações dela. As falas são originais, escritas no espírito do programa.
        </p>
      </div>
      <HostSuggestions library={list} onAdded={library.reload} />
      {list.length ? (
        <div className={hostStyles.grid}>
          {list.map((host) => (
            <HostCard key={host.id} host={host} onEdit={() => setEditing(host)} onDelete={() => setDeleting(host)} />
          ))}
        </div>
      ) : (
        <EmptyState title="A escadaria está vazia">Adicione quem vai receber os jogadores.</EmptyState>
      )}
      <ConfirmModal open={!!deleting} title="Remover da biblioteca" onClose={() => setDeleting(null)} confirmLabel="Remover" danger pending={remove.pending} onConfirm={handleDelete}>
        <p>"{deleting?.name}" sai da biblioteca. As temporadas que já apresenta continuam com as falas e com a foto.</p>
      </ConfirmModal>
    </div>
  );
}

function HostForm({ initial, pending, onSubmit, onCancel }: Readonly<{ initial: Host | null; pending: boolean; onSubmit: (input: HostInput) => Promise<void>; onCancel: () => void }>) {
  const [draft, setDraft] = useState(() => (initial ? draftOf(initial) : EMPTY_HOST));

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    await onSubmit(inputOf(draft));
  }

  return (
    <form className={hostStyles.fields} onSubmit={fireAndForget(handleSubmit)}>
      <HostFields value={draft} onChange={setDraft} />
      <div className={hostStyles.formActions}>
        <Button type="submit" pending={pending} disabled={!draft.name.trim()}>
          {initial ? 'Salvar alterações' : 'Adicionar'}
        </Button>
        <Button variant="quiet" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function HostCard({ host, onEdit, onDelete }: Readonly<{ host: Host; onEdit: () => void; onDelete: () => void }>) {
  const style = hostStyle(host.persona);
  return (
    <article className={hostStyles.card} aria-label={host.name}>
      <Portrait name={host.name} imageUrl={host.imageUrl} size="md" hideName />
      <div className={hostStyles.cardBody}>
        <h3 className={hostStyles.name}>{host.name}</h3>
        <p className={hostStyles.persona}>
          {style.label} · {style.inspiration}
        </p>
        <p className={hostStyles.quote}>{quoted(style.samples[0])}</p>
        <div className={hostStyles.actions}>
          <button type="button" className={linkStyles.inlineLink} onClick={onEdit}>
            {host.imageUrl ? 'Editar' : 'Editar e pôr a foto'}
          </button>
          <button type="button" className={linkStyles.dangerLink} onClick={onDelete}>
            Remover
          </button>
        </div>
      </div>
    </article>
  );
}
