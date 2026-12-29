import { useServices } from '../../app/services';
import { Button } from '../../components/ui/Button';
import type { Host } from '../../domain/models';
import { useAction } from '../../hooks/useAction';
import { fireAndForget } from '../../lib/async';
import type { HostInput } from '../../services/api/HostService';
import { suggestedHosts } from './hostDraft';
import styles from './Hosts.module.css';

/** Atalhos para quem apresenta o programa nos EUA e no Reino Unido, enquanto não estiverem na biblioteca. */
export function HostSuggestions({ library, onAdded }: Readonly<{ library: readonly Host[]; onAdded: (host: Host) => void }>) {
  const { hosts } = useServices();
  const add = useAction((input: HostInput) => hosts.create(input), { success: (h) => `${h.name} já pode apresentar as suas temporadas` });
  const suggested = suggestedHosts(library);
  if (!suggested.length) return null;

  async function handleAdd(input: HostInput) {
    const host = await add.run(input);
    if (host) onAdded(host);
  }

  return (
    <div className={styles.suggestions}>
      <span className={styles.suggestionsLabel}>Do programa:</span>
      {suggested.map((input) => (
        <Button key={input.name} variant="ghost" size="sm" disabled={add.pending} onClick={fireAndForget(() => handleAdd(input))}>
          Adicionar {input.name}
        </Button>
      ))}
    </div>
  );
}
