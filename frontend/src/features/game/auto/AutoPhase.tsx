import { useMemo } from 'react';
import { PortraitGrid } from '../../../components/player/PortraitGrid';
import { eventsAsConversations, momentEventsOf } from '../../../domain/events';
import type { GamePhase } from '../../../domain/enums';
import { FREE_MOMENTS, momentOf } from '../../../domain/moments';
import type { SpecialMoment } from '../../../domain/special';
import { useGame } from '../context/GameContext';
import { ArrivalPhase } from '../phases/ArrivalPhase';
import { BreakfastNews } from '../phases/BreakfastPhase';
import { FinalePhase } from '../phases/FinalePhase';
import { MissionSummary } from '../phases/MissionPhase';
import { RoundTableResult } from '../phases/RoundTablePhase';
import { MeetingResult } from '../phases/TraitorsMeetingPhase';
import { useShareConversations } from '../story/StoryContext';
import { DramaControls } from '../drama/DramaControls';
import { useDrama, useNarrative } from '../drama/DramaContext';
import { ActStage } from '../scenes/ActStage';
import { SceneStage } from '../scenes/SceneStage';
import { EndgameFeed } from './EndgameFeed';
import { EventFeed } from './EventFeed';
import sharedStyles from '../phases/shared/Shared.module.css';
import styles from './Auto.module.css';

/** Momentos em que as falas da simulação também vão para a arte do Instagram. */
const STORY_PHASES: GamePhase[] = ['ARRIVAL', 'BREAKFAST', 'MISSION'];
const STORY_MAX_CONVERSATIONS = 6;

const PROMPT: Partial<Record<GamePhase, string>> = {
  ARRIVAL: 'Os convidados estão chegando. Simule a chegada para ver as primeiras impressões.',
  TRAITOR_SELECTION: 'Simule para o castelo escolher os traidores (os mais dissimulados têm mais chance).',
  BREAKFAST: 'Simule o café da manhã: um a um, os jogadores descem, até a porta não abrir mais.',
  MISSION: 'Simule a missão do dia: os personagens jogam de acordo com as próprias habilidades.',
  ROUND_TABLE: 'Simule a mesa redonda: debates, votos e o banimento.',
  TRAITORS_MEETING: 'Simule a reunião na torre: os traidores escolhem a vítima (ou recrutam).',
  ENDGAME_ROUND_TABLE: 'Simule a reta final: a última mesa redonda (sem revelação) e o Fogo da Verdade, onde todos precisam concordar para encerrar.',
};

const SPECIAL_PROMPT: Record<SpecialMoment, string> = {
  DINNER: 'Esta noite não há torre: simule o jantar em que alguém vai aceitar o veneno, à vista de todos.',
  FIRE_CIRCLE: 'Hoje não há mesa redonda: simule o Círculo de Fogo, em que cada pessoa salva acende a tocha da próxima.',
};

/** O convite de cada momento livre. */
const FREE_PROMPT: Record<string, string> = {
  ARRIVAL_MORNING: 'A manhã no castelo: simule para ver quem procura quem longe do salão.',
  MORNING: 'A manhã no castelo: simule para ouvir as conversas entre o café e a missão.',
  AFTERNOON: 'A tarde no castelo: simule para ouvir o que se combina antes da noite.',
  EVENING: 'Antes de a noite cair, simule para ouvir o que ficou de hoje pelos cantos do castelo.',
};

/** Palco de uma temporada automática: resultado da fase + a narrativa do que aconteceu. */
export function AutoPhase() {
  const { state, today, playersById } = useGame();
  const phase = state.phase!;
  const moment = momentOf(state);
  const since = moment?.since ?? 0;
  const events = useMemo(() => momentEventsOf(today, phase, since), [today, phase, since]);
  // Momento livre: só as conversas (o resultado da fase é do próximo).
  const free = !!moment && FREE_MOMENTS.includes(moment.key);
  const simulated = useGame().state.phaseSimulated;
  // Modo Jogador com drama (inclusive depois de sair do jogo) e as cenas: a história aparece aos poucos.
  const drama = useDrama();
  // O que está no palco não se repete aqui.
  const shown = useNarrative(events);

  const conversations = useMemo(
    () => (STORY_PHASES.includes(phase) ? eventsAsConversations(events, playersById).slice(0, STORY_MAX_CONVERSATIONS) : []),
    [events, phase, playersById],
  );
  useShareConversations(conversations);

  if (phase === 'FINALE') return <FinalePhase />;

  // Fotos sempre no topo; no café, só depois de simular (antes, entregariam quem morreu). No drama, só no fim.
  const playing = !!drama && !drama.done;
  const showResult = (phase !== 'BREAKFAST' || simulated) && !playing && !free;
  const final = phase === 'ENDGAME_ROUND_TABLE';
  // Os baús de cada rodada esperam a história; quando a revelação começa, todas as rodadas já foram contadas.
  const rounds = playing && !drama.scene ? [] : (today?.roundTables.filter((t) => t.kind === 'ENDGAME') ?? []);
  return (
    <>
      {!final && <SceneStage />}
      {showResult && <PhaseResult phase={phase} simulated={simulated} />}
      {!simulated && shown.length > 0 && <EventFeed events={shown} playersById={playersById} />}
      {!simulated && <p className={styles.prompt}>{promptOf(phase, free ? moment.key : null, state.special ?? null)}</p>}
      {simulated && final && (
        <>
          <EndgameFeed events={shown} rounds={rounds} playersById={playersById} />
          <SceneStage />
        </>
      )}
      {simulated && !final && shown.length > 0 && <EventFeed events={shown} playersById={playersById} />}
      <ActStage />
      {simulated && <DramaControls />}
    </>
  );
}

function promptOf(phase: GamePhase, freeKey: string | null, special: SpecialMoment | null): string | undefined {
  if (freeKey) return FREE_PROMPT[freeKey];
  return special ? SPECIAL_PROMPT[special] : PROMPT[phase];
}

export function PhaseResult({ phase, simulated }: Readonly<{ phase: GamePhase; simulated: boolean }>) {
  const { state, today } = useGame();
  // O jantar e o Círculo de Fogo não têm vítima nem banido: a narrativa já conta tudo.
  if (state.special) return null;
  switch (phase) {
    case 'ARRIVAL':
      return <ArrivalPhase />;
    case 'BREAKFAST':
      return <BreakfastNews />;
    case 'TRAITOR_SELECTION': {
      const traitors = state.activePlayers.filter((p) => p.role === 'TRAITOR');
      return simulated && traitors.length ? (
        <div className={sharedStyles.section} style={{ marginTop: 0 }}>
          <h3 className={sharedStyles.sectionTitle}>Os traidores</h3>
          <PortraitGrid items={traitors} size="sm" caption={() => 'Traidor(a)'} />
        </div>
      ) : null;
    }
    case 'MISSION':
      return (
        <>
          {today?.missions.map((m) => (
            <MissionSummary key={m.id} mission={m} />
          ))}
        </>
      );
    case 'ROUND_TABLE': {
      const table = today?.roundTables.find((t) => t.kind === 'REGULAR');
      return table ? <RoundTableResult record={table} /> : null;
    }
    case 'ENDGAME_ROUND_TABLE':
      return null;
    case 'TRAITORS_MEETING':
      return today?.traitorsMeeting ? <MeetingResult meeting={today.traitorsMeeting} /> : null;
    default:
      return null;
  }
}
