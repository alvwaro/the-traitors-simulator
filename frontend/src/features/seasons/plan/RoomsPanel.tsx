import { DYNAMICS } from '@traitors/shared';
import type { ReactNode } from 'react';
import { Check } from '../../../components/ui/Form';
import { Panel } from '../../../components/ui/Panel';
import { DynamicSettings } from './DynamicSettings';
import { withDynamic, type DynamicValues, type PlanDraft } from './planDraft';
import seasons from '../pages/Seasons.module.css';

/** Modo Jogador: andar pelos cômodos do castelo ou falar com qualquer um. É como se joga, não uma dinâmica do programa. */
export function RoomsPanel({ value, onChange, status }: Readonly<{ value: PlanDraft; onChange: (value: PlanDraft) => void; status?: ReactNode }>) {
  const rooms = value.plan.dynamics.ROOMS as DynamicValues | undefined;
  return (
    <Panel title="Cômodos do castelo" actions={status}>
      <div className={seasons.formStack}>
        <p className={seasons.summary}>{DYNAMICS.ROOMS.description}</p>
        <Check
          label="Andar pelos cômodos: você só fala com quem está no mesmo lugar que você"
          checked={!!rooms}
          onChange={(e) => onChange(withDynamic(value, 'ROOMS', e.target.checked ? {} : null))}
        />
        {rooms && <DynamicSettings dynamic="ROOMS" values={rooms} onChange={(values) => onChange(withDynamic(value, 'ROOMS', values))} />}
      </div>
    </Panel>
  );
}
