import { useEffect, useId, useMemo, useRef, type CSSProperties } from 'react';
import { Portrait } from '../../../components/player/Portrait';
import { Button } from '../../../components/ui/Button';
import { fireChoiceLabel, isFire, leadersIn, scoresOf, type Ballot } from '../../../domain/ballots';
import type { Player } from '../../../domain/models';
import { useSequence } from '../../../hooks/useSequence';
import { cx } from '../../../lib/cx';
import { claimFocus } from '../../../lib/focus';
import { useGame } from '../context/GameContext';
import { DockedBar } from '../drama/StepBar';
import { countAt, countCaption, countTitle, slateOf, waitsOf, type Count, type Slate } from './count';
import { seatedInFront, seatStyles } from './seats';
import stage from './Stage.module.css';
import table from './Table.module.css';
import { TableSet, type SeatLook } from './TableSet';
import { goTo, useSeen } from './viewport';
import styles from './Votes.module.css';

interface VoteStageProps {
  ballot: Ballot;
  /** A tela vai até a votação: foi você quem a fez começar. Senão, ela espera no fim do que ainda há para ler. */
  cued: boolean;
  onDone: () => void;
}

/**
 * Uma rodada de votos, um por um: alguém se levanta com a lousa, a mesa espera um instante e o nome vira para todos. O
 * placar sobe a cada voto e, no fim, quem recebeu mais votos vai para o centro.
 */
export function VoteStage({ ballot, cued, onDone }: Readonly<VoteStageProps>) {
  const { playersById } = useGame();
  const ref = useRef<HTMLElement>(null);
  const proceed = useRef<HTMLButtonElement>(null);
  const captionId = useId();
  const seen = useSeen(ref);
  const waits = useMemo(() => waitsOf(ballot.votes), [ballot]);
  const { step, ended, skip } = useSequence(waits, seen);
  useEffect(() => {
    if (cued) goTo(ref.current);
  }, [cued]);
  useEffect(() => {
    if (seen && ended) claimFocus(proceed.current);
  }, [seen, ended]);

  const nameOf = (id: string) => playersById.get(id)?.name ?? '?';
  const count = countAt(ballot.votes, step);
  const title = countTitle(ballot, nameOf);
  const caption = countCaption(ballot, count, nameOf);

  return (
    <div>
      <section ref={ref} className={cx(stage.stage, !seen && stage.waiting)} aria-label={title}>
        <VotePicture ballot={ballot} count={count} slate={slateOf(count, nameOf)} />
        <div className={styles.legend}>
          <h3 className={stage.speaker}>{title}</h3>
          {/* A frase incompleta é só para os olhos: o leitor de tela ouve cada voto uma vez, inteiro. */}
          <p id={captionId} className={cx(stage.speech, styles.caption)} aria-live="polite">
            {count.turn && !count.read ? <span aria-hidden="true">{caption}</span> : caption}
          </p>
          <Scoreboard ballot={ballot} count={count} />
        </div>
      </section>
      <DockedBar label="Andamento da votação" status={`${count.told.length} de ${ballot.votes.length}`}>
        {!ended && (
          <Button variant="ghost" onClick={skip}>
            Revelar tudo
          </Button>
        )}
        <Button ref={proceed} disabled={!ended} aria-describedby={captionId} onClick={onDone}>
          Continuar
        </Button>
      </DockedBar>
    </div>
  );
}

interface VotePictureProps {
  ballot: Ballot;
  count: Count;
  slate: Slate | null;
}

/** A mesa durante a contagem: no centro, quem vota agora (ou, no fim, quem recebeu mais votos) e a lousa. */
function VotePicture({ ballot, count, slate }: Readonly<VotePictureProps>) {
  const { state, playersById } = useGame();
  const me = state.player?.playerId;
  const cast = useMemo(() => seatedInFront(ballot.seatedIds.flatMap((id) => playersById.get(id) ?? []), me), [ballot, playersById, me]);
  const places = useMemo(() => seatStyles(cast.length), [cast.length]);
  const { told, turn, read, ended } = count;
  const leaders = leadersIn(told);
  const voting = turn ? [turn.voterId] : [];
  const standing = ended ? leaders : voting;

  function look({ id }: Player): SeatLook {
    const received = told.filter((v) => v.targetId === id).length;
    const candidate = ballot.tiedIds.includes(id);
    return {
      className: cx(
        standing.includes(id) && styles.empty,
        ballot.tiedIds.length > 0 && !candidate && styles.outside,
        leaders.includes(id) && (leaders.length > 1 ? styles.tied : styles.leading),
        read && turn?.targetId === id && styles.hit,
      ),
      children: (received > 0 || candidate) && (
        <span key={received} className={styles.received}>
          {received}
        </span>
      ),
    };
  }

  return (
    <div className={cx(stage.picture, table.scene, styles.scene)} aria-hidden="true">
      <TableSet cast={cast} look={look}>
        {(turn || ended) && (
          <div key={turn?.id ?? 'fim'} className={styles.centre} style={{ '--n': standing.length } as CSSProperties}>
            <div className={styles.people}>
              {standing.map((id, k) => {
                const seat = cast.findIndex((p) => p.id === id);
                const { name, imageUrl } = cast[seat];
                return (
                  <div key={id} className={styles.person} style={{ ...places[seat], '--k': k } as CSSProperties}>
                    <Portrait name={name} imageUrl={imageUrl} size="lg" hideName eager />
                  </div>
                );
              })}
            </div>
            <div className={cx(styles.slate, slate && styles.turned)}>
              <div className={styles.sides}>
                <div className={styles.back} />
                <div className={styles.front}>{slate && <SlateText {...slate} />}</div>
              </div>
            </div>
          </div>
        )}
      </TableSet>
      <div className={table.shade} />
    </div>
  );
}

/** O giz se ajusta à palavra mais comprida e ao nome inteiro, que ocupa até duas linhas: nenhum sai da lousa. */
function SlateText({ text, detail }: Readonly<Slate>) {
  const letters = Math.max(text.length / 2, ...text.split(' ').map((word) => word.length));
  return (
    <>
      <p className={styles.chalk} style={{ '--letters': letters } as CSSProperties}>
        {text}
      </p>
      {detail && <p className={styles.detail}>{detail}</p>}
    </>
  );
}

interface Entry {
  id: string;
  name: string;
  player?: Player;
  votes: number;
  /** Em destaque, e por quê. */
  note?: string;
}

/** O placar: quem já recebeu votos, na ordem em que os nomes apareceram (na revotação, os empatados, a partir do zero). */
function Scoreboard({ ballot, count }: Readonly<{ ballot: Ballot; count: Count }>) {
  const { playersById } = useGame();
  const entries = isFire(ballot) ? fireEntries(count) : voteEntries(ballot, count, playersById);
  return (
    <ul className={styles.scores} aria-label="Placar">
      {entries.map(({ id, name, player, votes, note }) => (
        <li key={id} className={cx(styles.score, note && styles.ahead, note === TIE && styles.level)}>
          {player && <Portrait name={name} imageUrl={player.imageUrl} size="xs" hideName eager />}
          <span className={styles.name}>
            {name}
            {note && <small>{note}</small>}
          </span>
          <strong key={votes}>
            {votes}
            <span className="visually-hidden">{votes === 1 ? ' voto' : ' votos'}</span>
          </strong>
        </li>
      ))}
    </ul>
  );
}

const TIE = 'empate';

function voteEntries({ tiedIds }: Ballot, { told, ended }: Count, playersById: ReadonlyMap<string, Player>): Entry[] {
  const scores = scoresOf(told);
  const unvoted = tiedIds.filter((id) => !scores.some((s) => s.playerId === id)).map((playerId) => ({ playerId, votes: 0 }));
  const inOrder = tiedIds.length ? [...scores, ...unvoted].sort((a, b) => tiedIds.indexOf(a.playerId) - tiedIds.indexOf(b.playerId)) : scores;
  const leaders = leadersIn(told);
  const ahead = ended ? 'mais votado(a)' : 'na frente';
  const note = leaders.length > 1 ? TIE : ahead;
  return inOrder.map(({ playerId, votes }) => {
    const player = playersById.get(playerId);
    return { id: playerId, name: player?.name ?? '?', player, votes, note: leaders.includes(playerId) ? note : undefined };
  });
}

/** No fogo, uma só escolha por banir já basta para o jogo continuar. */
function fireEntries({ told, ended }: Count): Entry[] {
  const ends = told.filter((v) => v.choice === 'END_GAME').length;
  const bans = told.length - ends;
  return [
    { id: 'END_GAME', name: fireChoiceLabel.END_GAME, votes: ends, note: ended && !bans ? 'unanimidade' : undefined },
    { id: 'BANISH_AGAIN', name: fireChoiceLabel.BANISH_AGAIN, votes: bans, note: bans ? 'basta um' : undefined },
  ];
}
