import { Fragment, type ReactNode } from "react";
import { Portrait } from "../../../components/player/Portrait";
import { DaggerIcon, ShieldIcon } from "../../../components/ui/Icons";
import {
  ballotTitle,
  fireChoiceLabel,
  gatherBallots,
  isFire,
  scoresOf,
  type Ballot,
  type CastVote,
} from "../../../domain/ballots";
import { renderEvent, type RenderedEvent } from "../../../domain/events";
import type { Player, SimulationEventRecord } from "../../../domain/models";
import { cx } from "../../../lib/cx";
import { HostSpeech } from "../host/HostSpeech";
import { Clash, RivalryCard } from "../rivalry/RivalryFeed";
import { useCastAsOf } from "./CastAsOf";
import { Line } from "./Line";
import styles from "./Auto.module.css";

type Block =
  | { kind: "single"; item: RenderedEvent }
  | { kind: "votes"; id: string; ballot: Ballot; notes: Block[] }
  | { kind: "host"; items: RenderedEvent[] }
  | { kind: "clash"; items: RenderedEvent[] };

/** Partes da narrativa separadas por uma divisória discreta. */
type Section = "talk" | "story" | "votes" | "reveal" | "approach";

const SECTION_LABEL: Record<Section, string> = {
  talk: "Suas conversas",
  story: "No castelo",
  votes: "Votação",
  reveal: "Revelação",
  approach: "Vieram falar com você",
};

/**
 * Narrações logo depois da votação ou de uma revelação continuam na mesma parte
 * (como os escudos dos Baús do Acaso, abertos logo depois da revotação).
 */
const STICKY = new Set(["NARRATION", "BETRAYAL", "SECRET", "SHIELD"]);

function sectionOf(block: Block, previous: Section | undefined): Section {
  if (block.kind === "votes") return "votes";
  // Quem apresenta comenta o que acabou de acontecer: não abre outra parte.
  if (block.kind === "host") return previous ?? "story";
  if (block.kind === "clash") return "story";
  const kind = block.item.event.kind;
  if (kind === "PLAYER" || kind === "REACTION") return "talk";
  if (kind === "APPROACH") return "approach";
  if (kind === "REVEAL" || kind === "MURDER") return "reveal";
  if (STICKY.has(kind) && (previous === "votes" || previous === "reveal"))
    return previous;
  return "story";
}

function Divider({ label }: Readonly<{ label: string }>) {
  return (
    <div className={styles.divider} role="separator">
      <span>{label}</span>
    </div>
  );
}

/** O que se junta num bloco só quando vem em seguida: as falas de quem apresenta e o bate-boca de um embate. */
const GROUPED: Partial<Record<SimulationEventRecord["kind"], "host" | "clash">> = {
  HOST: "host",
  CLASH: "clash",
};

function toBlocks(
  events: readonly SimulationEventRecord[],
  render: (event: SimulationEventRecord) => RenderedEvent,
): Block[] {
  const blocks: Block[] = [];
  for (const { ballot, event } of gatherBallots(events)) {
    if (ballot) {
      const notes = toBlocks(ballot.notes, render);
      blocks.push({ kind: "votes", id: ballot.votes[0].id, ballot, notes });
      continue;
    }
    const item = render(event);
    const last = blocks.at(-1);
    const kind = GROUPED[item.event.kind];
    if (!kind) blocks.push({ kind: "single", item });
    else if (last?.kind === kind) last.items.push(item);
    else blocks.push({ kind, items: [item] });
  }
  return blocks;
}

function Faces({
  item,
  size = "sm",
}: Readonly<{
  item: RenderedEvent;
  size?: "xs" | "sm" | "md" | "lg";
}>) {
  if (item.players.length === 0) return null;
  return (
    <div className={styles.faces}>
      {item.players.map((p) => (
        <Portrait
          key={p.id}
          name={p.name}
          imageUrl={p.imageUrl}
          status={p.status}
          size={size}
          hideName={size === "xs"}
        />
      ))}
    </div>
  );
}

function Single({ item }: Readonly<{ item: RenderedEvent }>) {
  const { event } = item;
  let icon: ReactNode = null;
  if (event.kind === "SHIELD") icon = <ShieldIcon size={14} />;
  if (event.kind === "MURDER" || event.kind === "SECRET")
    icon = <DaggerIcon size={14} />;

  switch (event.kind) {
    case "DIALOGUE":
      // Todas as falas no mesmo formato: rostos e a frase (sem rótulo de teor).
      return (
        <article className={styles.dialogue}>
          <Faces item={item} />
          <p className={styles.line}>
            <Line parts={item.parts} />
          </p>
          {event.isPrivate && (
            <span className={styles.privateTag}>Em particular</span>
          )}
        </article>
      );
    case "APPROACH":
      return (
        <article
          className={cx(styles.exchange, styles.theirs, styles.approach)}
        >
          <Faces item={item} size="xs" />
          <p className={styles.line}>
            <Line parts={item.parts} />
          </p>
        </article>
      );
    case "PLAYER":
    case "REACTION":
      return (
        <article
          className={cx(
            styles.exchange,
            event.kind === "PLAYER" ? styles.mine : styles.theirs,
          )}
        >
          <Faces item={item} size="xs" />
          <p className={styles.line}>
            <Line parts={item.parts} />
          </p>
        </article>
      );
    case "REVEAL":
    case "MURDER":
      return (
        <article
          className={cx(
            styles.dramatic,
            event.kind === "MURDER" && styles.murder,
          )}
        >
          <Faces item={item} size="md" />
          <p className={styles.dramaticLine}>
            <Line parts={item.parts} />
          </p>
        </article>
      );
    case "RIVALRY":
      return <RivalryCard item={item} />;
    case "SECRET":
    case "RECRUITMENT":
      return (
        <article className={styles.secret}>
          <span className={styles.secretTag}>{icon} Só o público vê</span>
          <Faces item={item} size="xs" />
          <p className={styles.line}>
            <Line parts={item.parts} />
          </p>
        </article>
      );
    case "ALLIANCE":
    case "BETRAYAL":
    case "SHIELD":
      return (
        <article
          className={cx(
            styles.highlight,
            event.kind === "BETRAYAL" && styles.betrayal,
          )}
        >
          <Faces item={item} size="xs" />
          <p>
            {icon} <Line parts={item.parts} />
          </p>
        </article>
      );
    default:
      return (
        <div className={styles.narration}>
          {item.players.length > 0 && <Faces item={item} size="xs" />}
          <p>
            <Line parts={item.parts} />
          </p>
        </div>
      );
  }
}

type Cast = ReadonlyMap<string, Player>;

/**
 * Votação em duas colunas lado a lado; cada uma mostra quem votou → em quem votou.
 * No Fogo da Verdade (sem alvo), a última coluna mostra a escolha.
 */
function Votes({ ballot, cast }: Readonly<{ ballot: Ballot; cast: Cast }>) {
  const { votes } = ballot;
  const nameOf = (id: string) => cast.get(id)?.name ?? "?";
  const scores = scoresOf(votes).toSorted((a, b) => b.votes - a.votes);
  const half = Math.ceil(votes.length / 2);
  const columns =
    votes.length > 3 ? [votes.slice(0, half), votes.slice(half)] : [votes];
  return (
    <div className={styles.votes}>
      <h4 className={styles.votesTitle}>{ballotTitle(ballot, nameOf)}</h4>
      {scores.length > 0 && (
        <p className={styles.tally}>
          {scores.map((score) => (
            <span key={score.playerId} className={styles.tallyItem}>
              {nameOf(score.playerId)} <strong>{score.votes}</strong>
            </span>
          ))}
        </p>
      )}
      <div
        className={cx(
          styles.voteColumns,
          columns.length > 1 && styles.voteColumnsTwo,
        )}
      >
        {columns.map((column, c) => (
          <div key={c} className={styles.voteColumn}>
            <VoteTable votes={column} fire={isFire(ballot)} cast={cast} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Voter({ player }: Readonly<{ player: Player }>) {
  return (
    <span className={styles.voteWho}>
      <Portrait
        name={player.name}
        imageUrl={player.imageUrl}
        size="xs"
        hideName
      />
      <strong>{player.name}</strong>
    </span>
  );
}

function VoteTable({
  votes,
  fire,
  cast,
}: Readonly<{ votes: CastVote[]; fire: boolean; cast: Cast }>) {
  return (
    <table className={styles.voteTable}>
      <thead>
        <tr>
          <th scope="col">Quem votou</th>
          <th scope="col" aria-label="votou em" />
          <th scope="col">{fire ? "Escolha" : "Em quem"}</th>
        </tr>
      </thead>
      <tbody>
        {votes.map(({ id, voterId, targetId, choice }) => {
          const voter = cast.get(voterId);
          const target = targetId && cast.get(targetId);
          return (
            <tr key={id}>
              <td>{voter && <Voter player={voter} />}</td>
              <td className={styles.voteArrow}>→</td>
              <td>
                {target && <Voter player={target} />}
                {choice && (
                  <span className={styles.voteChoice}>
                    {fireChoiceLabel[choice]}
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** O acontecimento que abre o bloco. */
function idOf(block: Block): string {
  if (block.kind === "votes") return block.id;
  return (block.kind === "single" ? block.item : block.items[0]).event.id;
}

function BlockView({ block, cast }: Readonly<{ block: Block; cast: Cast }>) {
  switch (block.kind) {
    case "votes":
      return (
        <>
          <Votes ballot={block.ballot} cast={cast} />
          {block.notes.map((note) => (
            <BlockView key={idOf(note)} block={note} cast={cast} />
          ))}
        </>
      );
    case "host":
      return <HostSpeech items={block.items} />;
    case "clash":
      return <Clash items={block.items} />;
    default:
      return <Single item={block.item} />;
  }
}

/** A narrativa de uma fase simulada, na ordem em que aconteceu (o X de quem saiu só aparece quando a saída é contada). */
export function EventFeed({
  events,
  playersById,
}: Readonly<{
  events: SimulationEventRecord[];
  playersById: Map<string, Player>;
}>) {
  const asOf = useCastAsOf();
  const blocks = toBlocks(events, (e) => renderEvent(e, playersById, asOf));
  let previous: Section | undefined;
  return (
    <section className={styles.feed}>
      {blocks.map((block) => {
        const section = sectionOf(block, previous);
        const divider = previous !== undefined && section !== previous;
        previous = section;
        return (
          <Fragment key={idOf(block)}>
            {divider && <Divider label={SECTION_LABEL[section]} />}
            <BlockView block={block} cast={playersById} />
          </Fragment>
        );
      })}
    </section>
  );
}
