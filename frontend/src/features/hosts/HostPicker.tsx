import { hostStyle } from '@traitors/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useServices } from '../../app/services';
import { Portrait } from '../../components/player/Portrait';
import { Button } from '../../components/ui/Button';
import { ChoiceCards } from '../../components/ui/ChoiceCards';
import { Modal, ModalActions } from '../../components/ui/Modal';
import { ErrorState, Loading } from '../../components/ui/States';
import type { Host, SeasonHost } from '../../domain/models';
import { useAction } from '../../hooks/useAction';
import { useResource } from '../../hooks/useResource';
import type { HostInput } from '../../services/api/HostService';
import { EMPTY_HOST, inputOf, type HostDraft } from './hostDraft';
import { HostFields } from './HostFields';
import styles from './Hosts.module.css';
import { HostSuggestions } from './HostSuggestions';

const NOBODY = '';

interface HostPickerProps {
  /** null: ninguém apresenta. */
  value: string | null;
  onChange: (id: string | null) => void;
  /** Quem a temporada já tem (continua aqui mesmo que a ficha tenha saído da biblioteca). */
  current?: SeasonHost | null;
  /** Dá para criar outra ficha sem sair daqui (dentro de outro diálogo, não). */
  creatable?: boolean;
  disabled?: boolean;
}

/** Quem apresenta a temporada: alguém da biblioteca, ou ninguém. */
export function HostPicker({ value, onChange, current, creatable = true, disabled }: Readonly<HostPickerProps>) {
  const { hosts } = useServices();
  const library = useResource(() => hosts.list(), []);
  const [draft, setDraft] = useState<HostDraft | null>(null);
  const create = useAction((input: HostInput) => hosts.create(input), { success: (h) => `${h.name} entrou para a biblioteca` });

  if (library.error) return <ErrorState error={library.error} onRetry={library.reload} />;
  if (!library.data) return <Loading label="Abrindo os camarins" />;

  function added(host: Host) {
    library.reload();
    onChange(host.id);
  }

  async function handleCreate() {
    const host = draft && (await create.run(inputOf(draft)));
    if (!host) return;
    setDraft(null);
    added(host);
  }

  const known: SeasonHost[] = [...library.data];
  if (current && !known.some((h) => h.id === current.id)) known.push(current);
  const choices = [
    { value: NOBODY, title: 'Sem apresentador(a)', text: 'A história é contada só pela narração, como sempre foi.', media: <span className={styles.nobody} aria-hidden="true">—</span> },
    ...known.map((h) => ({ value: h.id, title: h.name, text: hostStyle(h.persona).label, media: <Portrait name={h.name} imageUrl={h.imageUrl} size="sm" hideName /> })),
  ];

  return (
    <div className={styles.picker}>
      <ChoiceCards label="Quem apresenta" value={value ?? NOBODY} choices={choices} disabled={disabled} onChange={(id) => onChange(id || null)} />
      <HostSuggestions library={library.data} onAdded={added} />
      {creatable ? (
        <div>
          <Button variant="ghost" size="sm" onClick={() => setDraft(EMPTY_HOST)}>
            Criar outro(a)
          </Button>
        </div>
      ) : (
        <p className={styles.persona}>
          Para criar ou editar fichas, vá em <Link to="/biblioteca/apresentadores">Apresentadores</Link>, na biblioteca.
        </p>
      )}
      <Modal
        open={!!draft}
        wide
        title="Novo(a) apresentador(a)"
        onClose={() => setDraft(null)}
        footer={<ModalActions onCancel={() => setDraft(null)} confirmLabel="Adicionar" pending={create.pending} disabled={!draft?.name.trim()} onConfirm={handleCreate} />}
      >
        {draft && <HostFields value={draft} onChange={setDraft} />}
      </Modal>
    </div>
  );
}
