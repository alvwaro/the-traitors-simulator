import { Fragment, type ReactNode } from "react";
import { Portrait } from "../../../components/player/Portrait";
import { DaggerIcon, ShieldIcon } from "../../../components/ui/Icons";
import { gatherBallots, scoresOf, type Ballot } from "../../../domain/ballots";
import { renderEvent, type RenderedEvent } from "../../../domain/events";
import type { Player, SimulationEventRecord } from "../../../domain/models";
import type { ConversationPart } from "../../../domain/phrases";
import { cx } from "../../../lib/cx";
import { HostSpeech } from "../host/HostSpeech";
import { Clash, RivalryCard } from "../rivalry/RivalryFeed";
import { useCastAsOf } from "./CastAsOf";
import { Line } from "./Line";
import styles from "./Auto.module.css";

type Block =
  | { kind: "single"; item: RenderedEvent }
  | { kind: "votes"; ballot: Ballot }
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

function toBlocks(items: readonly RenderedEvent[]): Block[] {
  const blocks: Block[] = [];
  for (const piece of gatherBallots(items)) {
    if (piece.ballot) {
      blocks.push({ kind: "votes", ballot: piece.ballot });
      continue;
    }
    const { item } = piece;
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

const names = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** Com empate há dois quadros: o título diz de qual rodada é cada um. */
function titleOf({ fire, tied, revoted }: Ballot): string {
  if (fire) return "Escolhas no fogo";
  if (tied.length > 0)
    return `Revotação entre ${names.format(tied.map((p) => p.name))}`;
  return revoted ? "Primeira votação" : "Votos";
}

/**
 * Votação em duas colunas lado a lado; cada uma mostra quem votou → em quem votou.
 * No Fogo da Verdade (sem alvo), a última coluna mostra a escolha.
 */
function Votes({ ballot }: Readonly<{ ballot: Ballot }>) {
  const { votes, fire } = ballot;
  const items = votes.map(({ item }) => item);
  const scores = scoresOf(votes);
  const half = Math.ceil(items.length / 2);
  const columns =
    items.length > 3 ? [items.slice(0, half), items.slice(half)] : [items];
  return (
    <div className={styles.votes}>
      <h4 className={styles.votesTitle}>{titleOf(ballot)}</h4>
      {scores.length > 0 && (
        <p className={styles.tally}>
          {scores.map((score) => (
            <span key={score.player.id} className={styles.tallyItem}>
              {score.player.name} <strong>{score.votes}</strong>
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
            <VoteTable items={column} fire={fire} />
          </div>
        ))}
      </div>
    </div>
  );
}

function VoteTable({ items, fire }: Readonly<{ items: RenderedEvent[]; fire: boolean }>) {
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
        {items.map(({ event, players, parts }) => {
          const [voter, target] = players;
          return (
            <tr key={event.id}>
              <td>
                {voter && (
                  <span className={styles.voteWho}>
                    <Portrait
                      name={voter.name}
                      imageUrl={voter.imageUrl}
                      size="xs"
                      hideName
                    />
                    <strong>{voter.name}</strong>
                  </span>
                )}
              </td>
              <td className={styles.voteArrow}>→</td>
              <td>
                {target ? (
                  <span className={styles.voteWho}>
                    <Portrait
                      name={target.name}
                      imageUrl={target.imageUrl}
                      size="xs"
                      hideName
                    />
                    <strong>{target.name}</strong>
                  </span>
                ) : (
                  <span className={styles.voteChoice}>{choiceOf(parts)}</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** "Ana jogou no fogo: encerrar o jogo." → "encerrar o jogo" */
function choiceOf(parts: ConversationPart[]): string {
  const text = parts
    .map((p) => (p.kind === "text" ? p.text : p.player.name))
    .join("");
  const after = text.split(":").slice(1).join(":").trim();
  return (after || text).replace(/.$/, "");
}

function firstOf(block: Block): RenderedEvent {
  if (block.kind === "single") return block.item;
  return block.kind === "votes" ? block.ballot.votes[0].item : block.items[0];
}

function BlockView({ block }: Readonly<{ block: Block }>) {
  switch (block.kind) {
    case "votes":
      return (
        <>
          <Votes ballot={block.ballot} />
          {toBlocks(block.ballot.votes.flatMap(({ notes }) => notes)).map((note) => (
            <BlockView key={firstOf(note).event.id} block={note} />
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
  const blocks = toBlocks(events.map((e) => renderEvent(e, playersById, asOf)));
  let previous: Section | undefined;
  return (
    <section className={styles.feed}>
      {blocks.map((block) => {
        const section = sectionOf(block, previous);
        const divider = previous !== undefined && section !== previous;
        previous = section;
        return (
          <Fragment key={firstOf(block).event.id}>
            {divider && <Divider label={SECTION_LABEL[section]} />}
            <BlockView block={block} />
          </Fragment>
        );
      })}
    </section>
  );
}
