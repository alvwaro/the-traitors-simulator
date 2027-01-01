import { renderEvent } from '../../../domain/events';
import { useGame } from '../context/GameContext';
import { useDrama } from '../drama/DramaContext';
import { BanishmentScene } from './BanishmentScene';
import { VoteStage } from './VoteStage';

/** O que a mesa está vendo agora: uma rodada de votos ou a saída de alguém. A história só segue depois. */
export function ActStage() {
  const { playersById } = useGame();
  const drama = useDrama();
  if (!drama?.act) return null;
  const { act, paced, next } = drama;
  if (act.kind === 'VOTES') return <VoteStage key={act.from} ballot={act.ballot} cued={paced} onDone={next} />;
  const [player] = renderEvent(act.event, playersById).players;
  return <BanishmentScene key={act.from} banishment={{ player, role: act.secret ? null : player.role, lastWords: act.lastWords }} onDone={next} />;
}
