import { settingsOf, type DynamicKey } from '@traitors/shared';
import { Check, RangeField } from '../../../components/ui/Form';
import type { DynamicValues } from './planDraft';
import styles from './Plan.module.css';

/** Os ajustes de uma dinâmica, tirados do registro: uma dinâmica nova já aparece com os dela. */
export function DynamicSettings({ dynamic, values, onChange }: Readonly<{ dynamic: DynamicKey; values: DynamicValues; onChange: (values: DynamicValues) => void }>) {
  return settingsOf(dynamic).map(([id, setting]) =>
    setting.type === 'number' ? (
      <RangeField
        key={id}
        label={setting.label}
        value={Number(values[id])}
        onChange={(value) => onChange({ ...values, [id]: value })}
        min={setting.min}
        max={setting.max}
        step={setting.step}
        unit={setting.unit}
        hint={setting.hint}
      />
    ) : (
      <Check
        key={id}
        className={styles.toggle}
        label={
          <>
            {setting.label}
            <span className={styles.toggleHint}>{setting.hint}</span>
          </>
        }
        checked={Boolean(values[id])}
        onChange={(e) => onChange({ ...values, [id]: e.target.checked })}
      />
    ),
  );
}
