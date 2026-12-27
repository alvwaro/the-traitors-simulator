import { planFrom, rebasePlan, samePlan } from '@traitors/shared';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useServices } from '../../../app/services';
import { Button } from '../../../components/ui/Button';
import { Field, Select } from '../../../components/ui/Form';
import { ConfirmModal } from '../../../components/ui/Modal';
import { Panel } from '../../../components/ui/Panel';
import { ErrorState, Loading } from '../../../components/ui/States';
import type { SeasonMode } from '../../../domain/enums';
import { missionPoolLabel } from '../../../domain/labels';
import type { MissionPool } from '../../../domain/models';
import { useResource } from '../../../hooks/useResource';
import { DynamicsList } from './DynamicsList';
import { MissionList, type ReplaceQuestion } from './MissionList';
import { hasOwnMissions, missionCatalog, planSummary, withDynamic, type PlanDraft } from './planDraft';
import styles from './Plan.module.css';

const POOL_GROUPS: readonly { label: string; pools: readonly MissionPool[] }[] = [
  { label: 'Estados Unidos', pools: ['US_S1', 'US_S2', 'US_S3', 'US_S4'] },
  { label: 'Reino Unido', pools: ['UK_S1', 'UK_S2', 'UK_S3'] },
  { label: 'Misturado', pools: ['MIX'] },
];

interface PlanEditorProps {
  value: PlanDraft;
  onChange: (value: PlanDraft) => void;
  mode: SeasonMode;
  /** A moeda da temporada: é nela que o dinheiro das missões entra. */
  currency: string;
}

interface PlanPanelProps extends PlanEditorProps {
  /** A situação do que foi mudado, no canto do título. */
  status?: ReactNode;
  /** Começa só com a temporada do programa; o resto abre no "Personalizar" (na criação, para a página não ficar enorme). */
  collapsible?: boolean;
}

/**
 * Missões, poderes e dinâmicas de uma temporada simulada. A temporada do programa escolhida é o ponto de partida;
 * dali em diante, cada missão e cada dinâmica entra, sai e é ajustada sozinha.
 */
export function PlanPanel({ status, collapsible = false, ...editor }: Readonly<PlanPanelProps>) {
  const { value, onChange, mode } = editor;
  const [open, setOpen] = useState(!collapsible);
  const [replacing, setReplacing] = useState<{ next: PlanDraft; question: ReplaceQuestion } | null>(null);
  const listsId = useId();

  function replace(next: PlanDraft, question: ReplaceQuestion) {
    if (hasOwnMissions(value.plan)) setReplacing({ next, question });
    else onChange(next);
  }

  function changeBase(missionPool: MissionPool) {
    replace(
      { missionPool, plan: rebasePlan(value.plan, value.missionPool, missionPool) },
      {
        title: 'Trocar a temporada do programa?',
        text: `As missões, a ordem e a final que você montou dão lugar às de "${missionPoolLabel[missionPool]}". As dinâmicas que você acrescentou, tirou ou ajustou continuam.`,
        confirmLabel: 'Trocar',
      },
    );
  }

  const toggle = (
    <Button variant="ghost" size="sm" aria-expanded={open} aria-controls={listsId} onClick={() => setOpen((o) => !o)}>
      {open ? 'Esconder' : 'Personalizar'}
    </Button>
  );

  return (
    <Panel title="Missões, poderes e dinâmicas" actions={collapsible ? toggle : status}>
      <Field
        label="Temporada do programa"
        className={styles.base}
        hint={
          <>
            O ponto de partida: traz as missões, a final e as dinâmicas dela. Daí em diante, mude o que quiser. <Link to={`/guia/${value.missionPool}`}>Ver no guia</Link>
          </>
        }
      >
        {(id) => (
          <Select id={id} value={value.missionPool} onChange={(e) => changeBase(e.target.value as MissionPool)}>
            {POOL_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.pools.map((pool) => (
                  <option key={pool} value={pool}>
                    {missionPoolLabel[pool]}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        )}
      </Field>
      {open ? (
        <div id={listsId} className={styles.lists}>
          <PlanLists {...editor} onReplace={replace} />
        </div>
      ) : (
        <p className={styles.closed}>
          {samePlan(withDynamic(value, 'ROOMS', null).plan, planFrom(value.missionPool)) ? 'Tudo como no programa.' : `Do seu jeito: ${planSummary(value, mode)}.`} Dá para mudar agora ou depois de criar, até abrir os portões.
        </p>
      )}
      <ConfirmModal
        open={!!replacing}
        title={replacing?.question.title}
        confirmLabel={replacing?.question.confirmLabel}
        danger={replacing?.question.danger}
        onClose={() => setReplacing(null)}
        onConfirm={() => {
          if (replacing) onChange(replacing.next);
          setReplacing(null);
        }}
      >
        <p className={styles.question}>{replacing?.question.text}</p>
      </ConfirmModal>
    </Panel>
  );
}

/** As duas listas. O catálogo de missões só é carregado quando elas aparecem. */
function PlanLists({ value, onChange, mode, currency, onReplace }: Readonly<PlanEditorProps & { onReplace: (next: PlanDraft, question: ReplaceQuestion) => void }>) {
  const { editions } = useServices();
  const guide = useResource(() => editions.guide(), []);
  const catalog = useMemo(() => (guide.data ? missionCatalog(guide.data) : null), [guide.data]);
  return (
    <>
      {catalog && <MissionList draft={value} catalog={catalog} currency={currency} onChange={onChange} onReplace={onReplace} />}
      {!catalog && (guide.error ? <ErrorState error={guide.error} onRetry={guide.reload} /> : <Loading label="Abrindo o catálogo de missões" />)}
      <DynamicsList draft={value} mode={mode} onChange={onChange} />
    </>
  );
}
