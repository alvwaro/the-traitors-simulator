import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Conversation } from '../../../domain/phrases';
import type { VoteDraft } from '../../../services/api/PhaseService';
import type { ChestsDraft, EndgameChoices } from './storyScene';

/** O que está na tela agora e ainda não foi registrado (a arte mostra exatamente o mesmo). */
interface StoryShared {
  conversations: Conversation[];
  /** Escudos escolhidos no formulário da missão. */
  shieldIds: string[];
  /** Escudos do formulário marcados como escondidos (aparecem como "?"). */
  hiddenShieldIds: string[];
  /** Votos marcados na mesa redonda. */
  votes: VoteDraft[];
  /** Mesa Final: as escolhas da rodada que está sendo marcada (a arte não as mostra; só sabe que a rodada nova começou). */
  endgameChoices: EndgameChoices;
  /** Baús do Acaso no desempate, antes de abrir: os empatados e quem já ficou com cada baú. */
  chests: ChestsDraft | null;
}

type Publish = <K extends keyof StoryShared>(key: K, value: StoryShared[K]) => void;

const NO_CHOICES: EndgameChoices = {};
const EMPTY: StoryShared = { conversations: [], shieldIds: [], hiddenShieldIds: [], votes: [], endgameChoices: NO_CHOICES, chests: null };
// Dois contextos: quem publica só pega a função (estável) e não redesenha a cada valor publicado;
// só quem lê (os botões das artes) redesenha.
const StoryValues = createContext<StoryShared>(EMPTY);
const StoryPublish = createContext<Publish>(() => {});

export function StoryProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [shared, setShared] = useState<StoryShared>(EMPTY);
  const [publish] = useState(() => <K extends keyof StoryShared>(key: K, value: StoryShared[K]) => setShared((s) => ({ ...s, [key]: value })));
  return (
    <StoryPublish.Provider value={publish}>
      <StoryValues.Provider value={shared}>{children}</StoryValues.Provider>
    </StoryPublish.Provider>
  );
}

export function useStoryShared(): StoryShared {
  return useContext(StoryValues);
}

export function useStoryConversations(): Conversation[] {
  return useContext(StoryValues).conversations;
}

/** Publica um valor da tela para a arte do Instagram; some quando o componente sai da tela. */
function useShare<K extends keyof StoryShared>(key: K, value: StoryShared[K]) {
  const set = useContext(StoryPublish);
  useEffect(() => {
    set(key, value);
    return () => set(key, EMPTY[key]);
  }, [key, value, set]);
}

export function useShareConversations(conversations: Conversation[]) {
  useShare('conversations', conversations);
}

export function useShareShields(playerIds: string[], hiddenIds: string[]) {
  useShare('shieldIds', playerIds);
  useShare('hiddenShieldIds', hiddenIds);
}

export function useShareVotes(votes: VoteDraft[]) {
  useShare('votes', votes);
}

/** As escolhas da rodada da Mesa Final no formulário (o valor precisa ser estável entre renderizações). */
export function useShareEndgameChoices(choices: EndgameChoices) {
  useShare('endgameChoices', choices);
}

/** O painel dos Baús do Acaso publica os empatados e a associação (o valor precisa ser estável entre renderizações). */
export function useShareChests(chests: ChestsDraft) {
  useShare('chests', chests);
}
