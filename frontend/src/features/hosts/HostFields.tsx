import { HOST_STYLES, hostStyle } from '@traitors/shared';
import { useState } from 'react';
import { IdentityFields } from '../../components/player/IdentityFields';
import { Portrait } from '../../components/player/Portrait';
import { Button } from '../../components/ui/Button';
import { ChoiceCards } from '../../components/ui/ChoiceCards';
import type { HostDraft } from './hostDraft';
import styles from './Hosts.module.css';

const PERSONAS = HOST_STYLES.map(({ id, label, inspiration, description }) => ({
  value: id,
  title: label,
  text: (
    <>
      <span className={styles.inspiration}>{inspiration}.</span> {description}
    </>
  ),
}));

/** A ficha de quem apresenta: nome, foto e o jeito de falar, com uma amostra das falas. */
export function HostFields({ value, onChange }: Readonly<{ value: HostDraft; onChange: (value: HostDraft) => void }>) {
  return (
    <div className={styles.fields}>
      <div className={styles.identity}>
        <Portrait name={value.name || '?'} imageUrl={value.imageUrl.trim() || null} size="md" hideName />
        <div className={styles.identityFields}>
          <IdentityFields
            name={value.name}
            imageUrl={value.imageUrl}
            onName={(name) => onChange({ ...value, name })}
            onImageUrl={(imageUrl) => onChange({ ...value, imageUrl })}
            namePlaceholder="Ex.: Alan Cumming"
            imageLabel="Link da foto (opcional)"
          />
        </div>
      </div>
      <ChoiceCards label="Jeito de apresentar" value={value.persona} choices={PERSONAS} onChange={(persona) => onChange({ ...value, persona })} />
      <Sample key={value.persona} persona={value.persona} />
    </div>
  );
}

/** Uma fala do estilo, para conhecer antes de escolher. */
function Sample({ persona }: Readonly<{ persona: HostDraft['persona'] }>) {
  const { samples } = hostStyle(persona);
  const [index, setIndex] = useState(0);
  return (
    <div className={styles.sample}>
      <p className={styles.quote} aria-live="polite">
        {quoted(samples[index])}
      </p>
      <Button variant="ghost" size="sm" onClick={() => setIndex((i) => (i + 1) % samples.length)}>
        Ver outra fala
      </Button>
    </div>
  );
}

/** As aspas do roteiro na forma impressa. */
export const quoted = (line: string) => line.replace(/^"/, '“').replace(/"$/, '”');
