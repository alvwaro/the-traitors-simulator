import { originalTraitors } from '@traitors/shared';
import { Portrait } from '../../../components/player/Portrait';
import { IdentityFields } from '../../../components/player/IdentityFields';
import { ChoiceCards } from '../../../components/ui/ChoiceCards';
import { RangeField } from '../../../components/ui/Form';
import type { HumanRole } from '../../../domain/enums';
import { MIN_PLAYERS_TO_START } from '../../../domain/rules';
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

/** A chance de o sorteio escolher você, com este elenco. */
function oddsText(players: number): string {
  if (players < MIN_PLAYERS_TO_START) return 'O toque no ombro pode ser o seu, com a mesma chance de qualquer cadeira.';
  const traitors = originalTraitors(players);
  return `Com ${players} jogadores, ${traitors === 1 ? 'há 1 Traidor' : `há ${traitors} Traidores`}: ${Math.round((100 * traitors) / players)}% de chance de ser você.`;
}

/** O papel de quem joga: escolhido (100%) ou deixado para o sorteio. `players`: quantos estão no elenco, contando você. */
export function RoleField({ value, onChange, players }: Readonly<{ value: HumanRole; onChange: (value: HumanRole) => void; players: number }>) {
  return (
    <ChoiceCards
      label="Seu papel"
      value={value}
      onChange={onChange}
      choices={[
        { value: 'RANDOM', title: 'Aleatório', text: oddsText(players) },
        { value: 'FAITHFUL', title: 'Fiel', text: 'Ninguém toca no seu ombro. Mais tarde, os Traidores ainda podem tentar recrutar você.' },
        { value: 'TRAITOR', title: 'Traidor(a)', text: 'O toque no ombro é seu, com certeza.' },
      ]}
    />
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
        hint="Em cada momento (chegada, café, missão, mesa redonda, mesa final) você pode falar com os personagens este número de vezes."
      />
    </div>
  );
}
