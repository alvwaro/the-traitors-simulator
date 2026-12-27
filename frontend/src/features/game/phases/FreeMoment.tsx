import type { PhrasePhase } from '../../../domain/enums';
import { useMoment } from '../context/MomentContext';
import { ConversationFeed } from '../phrases/ConversationFeed';
import autoStyles from '../auto/Auto.module.css';

/** O que cada momento livre da temporada manual mostra: a abertura e as conversas daquela hora do dia. */
const MOMENTS: Record<string, { text: string; phrases: PhrasePhase }> = {
  ARRIVAL_MORNING: { text: 'Cada um vai para um canto do castelo, e os grupos começam a se formar.', phrases: 'ARRIVAL' },
  MORNING: { text: 'Depois do café, as conversas continuam pelos cômodos. A missão vem em seguida.', phrases: 'MISSION' },
  AFTERNOON: { text: 'A missão acabou, e a mesa redonda começa a ser decidida pelos cantos.', phrases: 'ROUND_TABLE' },
  EVENING: { text: 'Antes da torre, o castelo inteiro comenta o dia.', phrases: 'ROUND_TABLE' },
};

export function FreeMoment() {
  const { moment } = useMoment();
  const shown = moment && MOMENTS[moment.key];
  if (!shown) return null;
  return (
    <>
      <p className={autoStyles.prompt}>{shown.text}</p>
      <ConversationFeed key={moment.key} phase={shown.phrases} moment={moment.key} />
    </>
  );
}
