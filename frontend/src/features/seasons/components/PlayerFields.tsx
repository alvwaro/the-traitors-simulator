import { Portrait } from '../../../components/player/Portrait';
import { IdentityFields } from '../../../components/player/IdentityFields';
import { RangeField } from '../../../components/ui/Form';
import { cx } from '../../../lib/cx';
import styles from './ModePicker.module.css';

export interface PlayerDraft {
  name: string;
  imageUrl: string;
  interactionLimit: number;
}

/** Modo Jogador: quem você é no castelo e quantas conversas pode ter em cada momento. */
export function PlayerFields({ value, onChange }: Readonly<{ value: PlayerDraft; onChange: (value: PlayerDraft) => void }>) {
  return (
    <>
      <div className={cx(styles.simulation, styles.you)}>
        <Portrait name={value.name || 'Você'} imageUrl={value.imageUrl.trim() || null} size="sm" hideName />
        <div className={styles.youFields}>
          <IdentityFields
            name={value.name}
            imageUrl={value.imageUrl}
            onName={(name) => onChange({ ...value, name })}
            onImageUrl={(imageUrl) => onChange({ ...value, imageUrl })}
            nameLabel="Seu nome no jogo"
            imageLabel="Sua foto (opcional)"
            namePlaceholder="Como o castelo vai te chamar"
          />
        </div>
      </div>
      <ConversationsField value={value.interactionLimit} onChange={(interactionLimit) => onChange({ ...value, interactionLimit })} />
    </>
  );
}

/** Quantas vezes o jogador pode falar com os personagens em cada momento. */
export function ConversationsField({ value, onChange }: Readonly<{ value: number; onChange: (value: number) => void }>) {
  return (
    <div className={styles.simulation}>
      <RangeField
        label="Conversas por momento"
        value={value}
        onChange={onChange}
        min={0}
        max={10}
        hint="Em cada momento (chegada, café, missão, mesa redonda, mesa final) você pode falar com os personagens este número de vezes. Seu papel é sorteado como o de qualquer um."
      />
    </div>
  );
}
