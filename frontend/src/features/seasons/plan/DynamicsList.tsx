import { DYNAMIC_KEYS, dynamicInMode, DYNAMICS, type DynamicKey } from '@traitors/shared';
import { useState } from 'react';
import { Button, IconButton } from '../../../components/ui/Button';
import { PlusIcon, RemoveIcon } from '../../../components/ui/Icons';
import { Modal } from '../../../components/ui/Modal';
import { EmptyState } from '../../../components/ui/States';
import type { SeasonMode } from '../../../domain/enums';
import { dynamicKindLabel } from '../../../domain/labels';
import { CatalogRow } from './CatalogRow';
import { DynamicSettings } from './DynamicSettings';
import { Explained } from './Explained';
import { byKind, isListed, listedDynamics, withDynamic, type DynamicValues, type PlanDraft } from './planDraft';
import { focusNextRow } from './rows';
import styles from './Plan.module.css';

interface DynamicsListProps {
  draft: PlanDraft;
  mode: SeasonMode;
  onChange: (draft: PlanDraft) => void;
}

/** Poderes, reviravoltas e acontecimentos da temporada: cada um entra, sai e é ajustado sozinho. */
export function DynamicsList({ draft, mode, onChange }: Readonly<DynamicsListProps>) {
  /** As que faltavam quando o catálogo foi aberto (null: fechado). Quem entra continua nele: dá para voltar atrás. */
  const [offered, setOffered] = useState<DynamicKey[] | null>(null);
  const active = listedDynamics(draft.plan, mode);
  const set = (key: DynamicKey, values: DynamicValues | null) => onChange(withDynamic(draft, key, values));
  const close = () => setOffered(null);

  return (
    <section className={styles.section} aria-label="Poderes e dinâmicas" data-rows>
      <header className={styles.head}>
        <div>
          <h3 className={styles.title}>Poderes e dinâmicas</h3>
          <p className={styles.note}>{active.length ? 'Cada uma acontece na hora dela, se o jogo chegar lá.' : 'Nenhuma: só as missões, a mesa redonda e a torre dos Traidores.'}</p>
        </div>
        <Button variant="ghost" onClick={() => setOffered(DYNAMIC_KEYS.filter((key) => isListed(key) && dynamicInMode(key, mode) && !active.includes(key)))} data-add>
          <PlusIcon />
          Adicionar dinâmica
        </Button>
      </header>

      <div className={styles.kinds}>
        {byKind(active).map(({ kind, keys }) => (
          <div key={kind}>
            <h4 className={styles.kind}>{dynamicKindLabel[kind]}</h4>
            <ul className={styles.rows}>
              {keys.map((key) => (
                <li key={key} className={styles.dynamic}>
                  <div className={styles.dynamicBody}>
                    <Explained name={DYNAMICS[key].name} line={DYNAMICS[key].summary}>
                      {DYNAMICS[key].description}
                    </Explained>
                    <DynamicSettings dynamic={key} values={draft.plan.dynamics[key] as DynamicValues} onChange={(values) => set(key, values)} />
                  </div>
                  <IconButton
                    label={`Tirar ${DYNAMICS[key].name}`}
                    data-remove
                    onClick={(e) => {
                      focusNextRow(e.currentTarget);
                      set(key, null);
                    }}
                  >
                    <RemoveIcon />
                  </IconButton>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Modal open={offered !== null} wide title="Adicionar dinâmica" onClose={close} footer={<Button onClick={close}>Pronto</Button>}>
        <div className={styles.scroll}>
          {offered?.length === 0 && <EmptyState title="Todas já estão na temporada">Para tirar ou ajustar uma delas, use a própria lista.</EmptyState>}
          {byKind(offered ?? []).map(({ kind, keys }) => (
            <section key={kind}>
              <h3 className={styles.groupTitle}>{dynamicKindLabel[kind]}</h3>
              <ul className={styles.rows}>
                {keys.map((key) => (
                  <CatalogRow key={key} name={DYNAMICS[key].name} chosen={active.includes(key)} onToggle={() => set(key, active.includes(key) ? null : {})}>
                    {DYNAMICS[key].description}
                  </CatalogRow>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Modal>
    </section>
  );
}
