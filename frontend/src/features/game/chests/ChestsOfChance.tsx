import { useId, useMemo, useState } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import { Button } from '../../../components/ui/Button';
import { Field, Select } from '../../../components/ui/Form';
import { chestColor, chestLabel, openChests } from '../../../domain/chests';
import type { Player } from '../../../domain/models';
import { fireAndForget } from '../../../lib/async';
import { gameRng } from '../../../lib/random';
import type { ChestDraft } from '../../../services/api/PhaseService';
import { useShareChests } from '../story/StoryContext';
import { ChestArt } from './ChestArt';
import styles from './Chests.module.css';

interface ChestsOfChanceProps {
  /** Os empatados de um empate que persistiu (só eles aparecem). */
  tied: Player[];
  /** Registra o banimento com os baús abertos; devolve se deu certo. */
  onOpen: (chests: ChestDraft[]) => Promise<boolean>;
  pending: boolean;
}

/**
 * Desempate pelos Baús do Acaso (modo manual): um baú por empatado, na ordem das cores, e cada um
 * recebe um jogador. Com todos associados, dá para abrir os baús. A arte (em "Estilizar baús", com os
 * outros botões de arte) acompanha a associação. O sorteio do baú vazio só acontece na abertura:
 * até lá, nem a tela sabe o que há dentro.
 */
export function ChestsOfChance({ tied, onOpen, pending }: Readonly<ChestsOfChanceProps>) {
  const titleId = useId();
  // owners[i] = quem ficou com o baú i ('' = ainda sem dono)
  const [owners, setOwners] = useState<string[]>(() => tied.map(() => ''));
  const byId = new Map(tied.map((p) => [p.id, p]));
  const assigned = owners.filter(Boolean).length;
  const complete = assigned === tied.length;

  // A arte dos baús lê o painel: os empatados e quem já ficou com cada baú.
  const tiedKey = tied.map((p) => p.id).join('|');
  const draft = useMemo(() => ({ tiedIds: tiedKey.split('|'), owners }), [tiedKey, owners]);
  useShareChests(draft);

  function assign(chest: number, playerId: string) {
    setOwners((current) => current.map((id, i) => (i === chest ? playerId : id)));
  }

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <div className={styles.header}>
        <h3 id={titleId} className={styles.title}>
          Baús do Acaso
        </h3>
        <p className={styles.hint}>
          Um baú para cada empatado: todos guardam um escudo, menos um, que está vazio. Quem abrir o baú vazio é banido(a) na hora. O
          escudo vale só para este desempate.
        </p>
      </div>

      <ol className={styles.slots}>
        {owners.map((ownerId, chest) => {
          const owner = byId.get(ownerId);
          const taken = new Set(owners.filter((id, i) => id && i !== chest));
          return (
            <li key={chestLabel(chest)} className={styles.slot}>
              <div className={styles.pair}>
                {owner ? (
                  <Portrait name={owner.name} imageUrl={owner.imageUrl} size="sm" hideName />
                ) : (
                  <Portrait name="Sem dono" imageUrl={null} mystery size="sm" hideName />
                )}
                <ChestArt color={chestColor(chest).hex} width={84} label={`${chestLabel(chest)}, fechado`} />
              </div>
              <Field label={chestLabel(chest)}>
                {(id) => (
                  <Select id={id} value={ownerId} onChange={(e) => assign(chest, e.target.value)}>
                    <option value="">Escolha o jogador</option>
                    {tied.map((p) => (
                      <option key={p.id} value={p.id} disabled={taken.has(p.id)}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </li>
          );
        })}
      </ol>

      <div className={styles.actions}>
        <span className={styles.progress} aria-live="polite">
          {complete ? 'Todos os baús têm dono.' : `${assigned} de ${tied.length} baús com dono`}
        </span>
        <Button disabled={!complete} pending={pending} onClick={fireAndForget(() => onOpen(openChests(gameRng, owners)))}>
          Abrir baús
        </Button>
      </div>
    </section>
  );
}
