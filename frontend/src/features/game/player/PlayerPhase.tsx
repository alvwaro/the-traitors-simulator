import { useMemo, useState, type ReactNode } from 'react';
import type { GamePhase } from '../../../domain/enums';
import { isTalk, momentEventsOf } from '../../../domain/events';
import { FREE_MOMENTS } from '../../../domain/moments';
import { introLength } from '../../../domain/scenes';
import { publicDeathIn, type SpecialMoment } from '../../../domain/special';
import type { Player, PlayerNeed, PlayerView, RoundTableRecord, SimulationEventRecord } from '../../../domain/models';
import { AutoPhase, PhaseResult } from '../auto/AutoPhase';
import { EndgameFeed } from '../auto/EndgameFeed';
import { EventFeed } from '../auto/EventFeed';
import { EliminationReveal, type Elimination } from '../components/EliminationReveal';
import { useGame } from '../context/GameContext';
import { InvitesPanel } from './panels/InvitesPanel';
import { MissionPanel } from './panels/MissionPanel';
import { OfferPanel } from './panels/OfferPanel';
import { DuelVotePanel, RivalryPanel } from './panels/RivalryPanels';
import { SeerAnnouncePanel, SeerPanel } from './panels/SeerPanels';
import { ChestPickPanel, PardonPanel } from './panels/TablePanels';
import { TalkPanel } from './panels/TalkPanel';
import { TowerPanel } from './panels/TowerPanel';
import { FireOfTruthPanel, VotePanel } from './panels/VotePanels';
import { DramaControls } from '../drama/DramaControls';
import { useDrama, useNarrative } from '../drama/DramaContext';
import { ActStage } from '../scenes/ActStage';
import { SceneStage } from '../scenes/SceneStage';
import type { OnResult } from './useDecision';
import { RoleReveal, SpectatorBanner, YouCard } from './YouCard';
import styles from './Player.module.css';

/** O que aparece antes de simular cada momento, do ponto de vista de quem está jogando. */
const PROMPT: Partial<Record<GamePhase, string>> = {
  ARRIVAL: 'Você acabou de chegar ao castelo. Converse com quem quiser e, quando estiver pronto(a), continue.',
  TRAITOR_SELECTION: 'Meia-noite. Olhos vendados, todos em círculo. Continue para saber se o toque no ombro será seu.',
  BREAKFAST: 'Hora do café da manhã. Continue para ver quem desce as escadas (e quem não desce). Depois, converse.',
  MISSION: 'A missão do dia vai começar. Converse com o grupo e depois continue.',
  ROUND_TABLE: 'As velas da mesa redonda estão acesas. Faça sua campanha e depois vote.',
  TRAITORS_MEETING: 'A noite cai sobre o castelo. Você vai dormir sem saber quem estará no café amanhã.',
  ENDGAME_ROUND_TABLE: 'A reta final. Primeiro, a última mesa redonda: quem sair não revela o papel. Depois, o Fogo da Verdade: para encerrar o jogo, todos precisam concordar.',
};

/** O convite de cada momento. */
const MOMENT_PROMPT: Record<string, string> = {
  ARRIVAL: 'Os portões do castelo vão se abrir. Abra-os para ver todos chegando; depois, explore o castelo.',
  ARRIVAL_MORNING: 'A manhã no castelo: cada um foi para um canto. Escolha um cômodo e converse.',
  SELECTION: 'Todos à mesa redonda, de olhos vendados. Continue para saber se o toque no ombro será seu.',
  MORNING: 'A manhã no castelo: cada um foi para um canto. Escolha um cômodo e converse; depois, vá para a missão.',
  AFTERNOON: 'A tarde no castelo: depois da missão, cada um foi para um canto. Escolha um cômodo e converse; quando quiser, vá para a mesa redonda.',
  EVENING: 'Antes da noite, cada um foi para um canto do castelo. Escolha um cômodo e converse.',
};

/** Nos dias em que algo toma o lugar da mesa redonda ou da torre. */
const SPECIAL_PROMPT: Record<SpecialMoment, string> = {
  DINNER: 'Um sino toca: o castelo inteiro foi chamado para um jantar à luz de velas. Aceite o que quiser, de quem quiser.',
  FIRE_CIRCLE: 'Hoje não há mesa redonda. No pátio, um círculo de tochas apagadas: quem receber o fogo está a salvo e escolhe o próximo.',
};

/** Nos cômodos de antes, o convite para o que vem depois. */
const BEFORE_SPECIAL: Record<string, string> = {
  AFTERNOON: 'A tarde no castelo: hoje não há mesa redonda, e sim o Círculo de Fogo. Escolha um cômodo e converse com quem pode salvar você.',
  EVENING: 'Antes do jantar, cada um foi para um canto do castelo. Escolha um cômodo e converse.',
};

/** O convite antes de simular: o do momento ou o da fase. Sem os cômodos, dá para falar com qualquer um. */
function promptOf(phase: GamePhase, me: PlayerView, special: SpecialMoment | null): string | undefined {
  const text = special ? (me.moment && BEFORE_SPECIAL[me.moment.key]) || SPECIAL_PROMPT[special] : (me.moment && MOMENT_PROMPT[me.moment.key]) || PROMPT[phase];
  return me.rooms ? text : text?.replace('Escolha um cômodo e converse', 'Converse');
}

/** Momentos que mostram a parede de fotos do elenco. */
const WALL_PHASES: GamePhase[] = ['ARRIVAL', 'BREAKFAST'];

/** Painel de cada decisão que o jogo espera de você. */
const DECISION_PANELS: Record<PlayerNeed, (me: PlayerView, onResult: OnResult) => ReactNode> = {
  OFFER: () => null,
  SEER_ANNOUNCE: (me, onResult) => <SeerAnnouncePanel me={me} onResult={onResult} />,
  RIVALRY: (me) => <RivalryPanel me={me} />,
  VOTE: (me, onResult) => (me.rivalry ? <DuelVotePanel me={me} onResult={onResult} /> : <VotePanel me={me} onResult={onResult} kind={me.finalStage === 'TABLE' ? 'FINAL_TABLE' : 'REGULAR'} />),
  REVOTE: (me, onResult) => <VotePanel me={me} onResult={onResult} kind="TIE" />,
  FINAL_TABLE: (me, onResult) => <FireOfTruthPanel me={me} onResult={onResult} />,
  FIRE_VOTE: (me, onResult) => <VotePanel me={me} onResult={onResult} kind="FIRE" />,
  TOWER: (me, onResult) => <TowerPanel me={me} onResult={onResult} />,
  SEER: (me, onResult) => <SeerPanel me={me} onResult={onResult} />,
  MISSION: (me, onResult) => <MissionPanel me={me} onResult={onResult} />,
  CHEST: (me, onResult) => <ChestPickPanel me={me} onResult={onResult} />,
  PARDON: (me, onResult) => <PardonPanel me={me} onResult={onResult} />,
};

/** Tela do modo Jogador: o usuário é um participante e só vê o que um participante veria. */
export function PlayerPhase() {
  const { state, today, playersById } = useGame();
  const me = state.player!;
  const phase = state.phase!;
  // Cada momento é uma tela: só os acontecimentos dele (o que veio antes é de outro momento).
  const since = me.spectator ? 0 : (me.moment?.since ?? 0);
  const events = useMemo(() => momentEventsOf(today, phase, since), [today, phase, since]);
  const talk = useMemo(() => events.filter(isTalk), [events]);
  const story = useMemo(() => events.filter((e) => !isTalk(e)), [events]);
  const simulated = state.phaseSimulated;
  const special = state.special ?? null;
  const [revealed, setRevealed] = useState<Elimination | null>(null);
  const drama = useDrama();
  // Drama: enquanto a história do momento aparece aos poucos, o resultado e as escolhas esperam.
  const playing = !!drama && !drama.done;
  const final = phase === 'ENDGAME_ROUND_TABLE';
  // Na final, as suas conversas ficam na rodada em que aconteceram. O que está no palco não se repete na narrativa.
  const shownStory = useNarrative(final ? events : story);

  if (me.spectator) {
    // A sua saída também é contada pela história: o aviso espera por ela (nos momentos seguintes, já é sabida).
    const leftNow = playersById.get(me.playerId)?.eliminatedDayId === today?.day.id && (me.status === 'MURDERED') === (phase === 'TRAITORS_MEETING' || (phase === 'MISSION' && publicDeathIn(today) === me.playerId));
    return (
      <>
        {!me.isActive && !(playing && leftNow) && <SpectatorBanner me={me} />}
        <AutoPhase />
      </>
    );
  }

  const faithfulNight = phase === 'TRAITORS_MEETING' && me.role !== 'TRAITOR' && !me.pendingOffer && me.need !== 'SEER';
  // Nos momentos livres não há resultado de fase: só as conversas.
  const roomMoment = !!me.moment && FREE_MOMENTS.includes(me.moment.key);
  const showResult = shouldShowResult(phase, me, simulated, faithfulNight) && !playing && !roomMoment;
  // A página segue a ordem dos acontecimentos: no café, primeiro a revelação e depois as conversas;
  // nos outros momentos, primeiro as conversas, depois o que aconteceu e, por último, a escolha da vez.
  // No café e na chegada, primeiro a cena e só depois as conversas.
  const storyFirst = phase === 'BREAKFAST' || me.moment?.key === 'ARRIVAL';
  // À mesa, o que já aconteceu vem em cima (as rodadas da final, quem acabou de entrar); conversar e votar, juntos embaixo.
  const tableFirst = final || (phase === 'ROUND_TABLE' && (me.need === 'VOTE' || me.need === 'RIVALRY'));
  // A parede de fotos é da cena (chegada e café); nos cômodos não aparece.
  const wall = WALL_PHASES.includes(phase) && (!me.moment || me.moment.key === 'ARRIVAL' || me.moment.key === 'BREAKFAST');
  // Os baús de cada rodada esperam a história; quando a revelação começa, todas as rodadas já foram contadas.
  const rounds = playing && !drama.scene ? NO_ROUNDS : (today?.roundTables.filter((t) => t.kind === 'ENDGAME') ?? NO_ROUNDS);
  // Quem apresenta abre o momento: a fala vem antes das conversas.
  const intro = storyFirst || tableFirst ? 0 : introLength(shownStory);
  const storyFeed = (
    <>
      <StoryFeed
        phase={phase}
        story={shownStory.slice(intro)}
        rounds={rounds}
        playersById={playersById}
        prompt={!simulated && talk.length === 0 && !me.need ? promptOf(phase, me, special) : undefined}
      />
      {final && <SceneStage />}
      <ActStage />
      <DramaControls />
    </>
  );
  // No drama, quem morreu aparece na própria história, passo a passo (a cena de eliminação entregaria antes).
  const decision = me.need && !playing && DECISION_PANELS[me.need](me, drama ? noReveal : setRevealed);
  const conversation = (
    <>
      {me.canTalk && !playing && <TalkPanel me={me} />}
      {!final && talk.length > 0 && <EventFeed events={talk} playersById={playersById} />}
    </>
  );

  return (
    <>
      <YouCard me={me} phase={phase} />
      {!final && <SceneStage />}

      {phase === 'TRAITOR_SELECTION' && simulated && !playing && <RoleReveal me={me} playersById={playersById} />}
      {/* A parede de fotos (chegada e café) fica sempre no topo. */}
      {showResult && wall && <PhaseResult phase={phase} simulated={simulated} />}
      {me.pendingOffer && !playing && <OfferPanel me={me} onResult={drama ? noReveal : setRevealed} />}

      {storyFirst && (
        <>
          {storyFeed}
          {decision}
          {conversation}
        </>
      )}
      {tableFirst && (
        <>
          {storyFeed}
          {conversation}
          {decision}
        </>
      )}
      {!storyFirst && !tableFirst && (
        <>
          {intro > 0 && <EventFeed events={shownStory.slice(0, intro)} playersById={playersById} />}
          {conversation}
          {storyFeed}
          {decision}
          {showResult && !wall && <PhaseResult phase={phase} simulated={simulated} />}
        </>
      )}
      {faithfulNight && simulated && (
        <p className={styles.prompt}>
          {special === 'DINNER' ? 'O jantar acabou. Amanhã cedo você descobre o que ele escondia.' : 'A noite passou. O que aconteceu na torre você só vai descobrir no café da manhã.'}
        </p>
      )}

      {/* Pedidos de aliança sempre no fim da página, para não se perderem no meio da história. */}
      {me.invites.length > 0 && (!me.need || me.need === 'VOTE') && !playing && <InvitesPanel me={me} />}

      <EliminationReveal elimination={revealed} onClose={() => setRevealed(null)} />
    </>
  );
}

/**
 * Parede de fotos (chegada e café): some enquanto você escolhe com quem falar, para não duplicar os rostos;
 * no café, ela só aparece depois da revelação. Na escolha dos traidores e na noite do fiel, não aparece.
 */
function shouldShowResult(phase: GamePhase, me: PlayerView, simulated: boolean, faithfulNight: boolean): boolean {
  if (phase === 'TRAITOR_SELECTION' || faithfulNight) return false;
  if (!WALL_PHASES.includes(phase)) return true;
  return !me.canTalk && (phase !== 'BREAKFAST' || simulated);
}

const NO_ROUNDS: RoundTableRecord[] = [];

/** Sem a cena de eliminação (no drama, a saída já aparece na história). */
const noReveal: OnResult = () => undefined;

/**
 * A história da fase (a reta final em blocos, na ordem: a última mesa, cada rodada do fogo e a revelação) ou, antes
 * de simular, o convite.
 */
function StoryFeed({
  phase,
  story,
  rounds,
  playersById,
  prompt,
}: Readonly<{ phase: GamePhase; story: SimulationEventRecord[]; rounds: RoundTableRecord[]; playersById: Map<string, Player>; prompt?: string }>) {
  if (story.length === 0) return prompt ? <p className={styles.prompt}>{prompt}</p> : null;
  if (phase === 'ENDGAME_ROUND_TABLE') return <EndgameFeed events={story} rounds={rounds} playersById={playersById} foldPast />;
  return <EventFeed events={story} playersById={playersById} />;
}
