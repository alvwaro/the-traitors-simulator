import { Panel } from '../../../components/ui/Panel';
import type { ReactElement, ReactNode } from 'react';
import { GamePhase, type SeasonMode } from '../../../domain/enums';
import { eventsOf, renderEvent } from '../../../domain/events';
import { currentLabel } from '../../../domain/special';
import { useMoment } from '../context/MomentContext';
import { FreeMoment } from '../phases/FreeMoment';
import { useGame } from '../context/GameContext';
import { phaseComponents } from '../phases';
import { AutoPhase } from '../auto/AutoPhase';
import { useDrama } from '../drama/DramaContext';
import { DramaControls } from '../drama/DramaControls';
import { HostSpeech } from '../host/HostSpeech';
import { PlayerPhase } from '../player/PlayerPhase';
import { SceneStage } from '../scenes/SceneStage';
import styles from './GameView.module.css';

/** Temporadas simuladas têm uma tela só; as manuais, um formulário por fase. */
const MODE_COMPONENTS: Partial<Record<SeasonMode, () => ReactElement | null>> = { PLAYER: PlayerPhase, AUTOMATIC: AutoPhase };

const SINISTER: GamePhase[] = [GamePhase.TRAITOR_SELECTION, GamePhase.TRAITORS_MEETING, GamePhase.ENDGAME_ROUND_TABLE, GamePhase.FINALE];

/** Temporada manual: a cena (ou a fala de quem apresenta) vem antes do que a fase registra. Na final, ninguém vê quem venceu antes da revelação. */
function Hosted({ children }: Readonly<{ children: ReactNode }>) {
  const { state, today, playersById } = useGame();
  const drama = useDrama();
  const events = eventsOf(today, state.phase!);
  if (!events.length) return children;
  if (!drama) {
    return (
      <>
        <HostSpeech items={events.map((e) => renderEvent(e, playersById))} />
        <div className={styles.afterHost}>{children}</div>
      </>
    );
  }
  return (
    <>
      <SceneStage />
      <DramaControls />
      {drama.done && <div className={styles.afterHost}>{children}</div>}
    </>
  );
}

/** Palco da fase atual: escolhe o componente certo no registro de fases. */
export function PhaseStage() {
  const { state } = useGame();
  const { moment, manualFree } = useMoment();
  if (!state.phase) return null;

  // Temporada automática: a simulação decide e a tela só narra.
  const PhaseComponent = manualFree ? FreeMoment : MODE_COMPONENTS[state.season.mode] ?? phaseComponents[state.phase];
  const content = <PhaseComponent />;
  return (
    <Panel tone={SINISTER.includes(state.phase) && !manualFree ? 'blood' : 'stone'} title={moment?.label ?? currentLabel(state)}>
      {state.season.mode === 'MANUAL' && !manualFree ? <Hosted>{content}</Hosted> : content}
    </Panel>
  );
}
