import { useMemo, useState } from 'react';
import { ballotsOf, type Ballot } from '../../../../domain/ballots';
import type { Player, RoundTableChest, RoundTableRecord } from '../../../../domain/models';
import { OpenedChests } from '../../chests/OpenedChests';
import { BanishmentScene, type Banishment } from '../../scenes/BanishmentScene';
import { VoteStage } from '../../scenes/VoteStage';

/** Uma mesa que acabou de ser registrada à mão. */
export interface Ceremony {
  record: RoundTableRecord;
  /** Quem estava à mesa. */
  seatedIds: string[];
  /** Quem saiu (ninguém, se todos votaram para encerrar o jogo). */
  banished?: Player;
}

type Part = { ballot: Ballot } | { chests: RoundTableChest[] } | { banishment: Banishment };

function partsOf({ record, seatedIds, banished }: Ceremony): Part[] {
  const ballots = ballotsOf(record, seatedIds).map((ballot) => ({ ballot }));
  const chests = record.chests?.length ? [{ chests: record.chests }] : [];
  const exit = banished ? [{ banishment: { player: banished, role: record.revealedRole } }] : [];
  return [...ballots, ...chests, ...exit];
}

/** O que foi registrado, contado como nas temporadas simuladas: voto a voto, os Baús do Acaso e a saída. */
export function TableCeremony({ record, seatedIds, banished, onDone }: Readonly<Ceremony & { onDone: () => void }>) {
  const parts = useMemo(() => partsOf({ record, seatedIds, banished }), [record, seatedIds, banished]);
  const [at, setAt] = useState(0);
  const next = at + 1 < parts.length ? () => setAt(at + 1) : onDone;
  const part = parts[at];
  if ('ballot' in part) return <VoteStage key={at} ballot={part.ballot} cued onDone={next} />;
  if ('chests' in part) return <OpenedChests chests={part.chests} opening onOpened={next} />;
  return <BanishmentScene banishment={part.banishment} onDone={next} />;
}
