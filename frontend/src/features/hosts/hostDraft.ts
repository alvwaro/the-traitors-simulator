import { HostPersona } from '../../domain/enums';
import type { HostProfile } from '../../domain/models';
import type { HostInput } from '../../services/api/HostService';

/** O formulário de quem apresenta. */
export interface HostDraft {
  name: string;
  imageUrl: string;
  persona: HostPersona;
}

export const EMPTY_HOST: HostDraft = { name: '', imageUrl: '', persona: HostPersona.THEATRICAL };

export const draftOf = ({ name, imageUrl, persona }: HostProfile): HostDraft => ({ name, imageUrl: imageUrl ?? '', persona });

export const inputOf = ({ name, imageUrl, persona }: HostDraft): HostInput => ({ name: name.trim(), imageUrl: imageUrl.trim() || null, persona });

/** Quem apresenta o programa: um atalho para a biblioteca não começar vazia (a foto fica por conta de quem adiciona). */
const FROM_THE_SHOW: readonly HostInput[] = [
  { name: 'Alan Cumming', persona: HostPersona.THEATRICAL },
  { name: 'Claudia Winkleman', persona: HostPersona.DEADPAN },
];

/** Os atalhos que ainda não estão na biblioteca. */
export function suggestedHosts(library: readonly { name: string }[]): readonly HostInput[] {
  const names = new Set(library.map((h) => h.name.toLowerCase()));
  return FROM_THE_SHOW.filter((h) => !names.has(h.name.toLowerCase()));
}
