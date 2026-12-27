import { useState } from 'react';
import { useServices } from '../../../app/services';
import { Portrait } from '../../../components/player/Portrait';
import { Button } from '../../../components/ui/Button';
import { emptyChestOwner } from '../../../domain/chests';
import type { EndgameChoice } from '../../../domain/enums';
import type { RoundTableRecord } from '../../../domain/models';
import { LAST_TWO } from '../../../domain/rules';
import { useAction } from '../../../hooks/useAction';
import type { ChestDraft, EndgameRoundTableInput, VoteDraft } from '../../../services/api/PhaseService';
import { ChestsOfChance } from '../chests/ChestsOfChance';
import { OpenedChests } from '../chests/OpenedChests';
import { BanishedRole } from '../components/BanishedRole';
import { EliminationReveal, type Elimination } from '../components/EliminationReveal';
import { useGame } from '../context/GameContext';
import { useShareEndgameChoices, useShareVotes } from '../story/StoryContext';
import type { OnBanished } from './RoundTablePhase';
import { BanishmentPicker, banishmentOf, useBallot } from './shared/Banishment';
import styles from './shared/Shared.module.css';
import { fireAndForget } from '../../../lib/async';
import { gameRng } from '../../../lib/random';

/** Mesa final: rodadas de "encerrar ou banir de novo" até a unanimidade. */
export function EndgameRoundTablePhase() {
  const { today, state } = useGame();
  const [revealed, setRevealed] = useState<Elimination | null>(null);
  // Baús do Acaso: primeiro os baús abrem na tela, depois vem a revelação do banido.
  const [afterChests, setAfterChests] = useState<Elimination | null>(null);
  const rounds = today?.roundTables.filter((t) => t.kind === 'ENDGAME') ?? [];
  // Com dois, o jogo acaba sozinho: não há mais o que escolher.
  const lastTwo = state.activePlayers.length <= LAST_TWO;
  const finished = lastTwo || (rounds.at(-1)?.endgameVotes.every((v) => v.choice === 'END_GAME') ?? false);
  // Quem saiu na rodada anterior sem revelar o papel: a próxima já começa sem revelar.
  const lastOut = rounds.findLast((r) => r.banishedPlayerId);
  const revealByDefault = !lastOut || lastOut.revealedRole !== null;

  function chestsOpened() {
    setRevealed(afterChests);
    setAfterChests(null);
  }

  return (
    <>
      {rounds.map((r, i) => (
        <EndgameRoundSummary
          key={r.id}
          record={r}
          index={i + 1}
          opening={!!afterChests && i === rounds.length - 1 && r.banishedPlayerId === afterChests.player.id}
          onOpened={chestsOpened}
        />
      ))}
      {finished ? (
        <p className={styles.news} style={{ marginTop: '1.2rem' }}>
          {lastTwo ? 'Restam só dois: o jogo acabou. Avance para a revelação final.' : 'Todos votaram para encerrar. Avance para a final.'}
        </p>
      ) : (
        // Uma rodada nova (registrada ou desfeita com "voltar") começa com o formulário limpo.
        <EndgameRoundForm
          key={rounds.length + 1}
          roundNumber={rounds.length + 1}
          revealByDefault={revealByDefault}
          onBanished={(e, byChests) => (byChests ? setAfterChests(e) : setRevealed(e))}
        />
      )}
      <EliminationReveal elimination={revealed} onClose={() => setRevealed(null)} />
    </>
  );
}

interface EndgameRoundSummaryProps {
  record: RoundTableRecord;
  index: number;
  /** Dentro do bloco da etapa (o título do bloco já diz qual é). */
  inStage?: boolean;
  /** Os baús desta rodada acabaram de ser abertos: o resultado aparece depois da abertura. */
  opening?: boolean;
  onOpened?: () => void;
}

/** Resultado de uma rodada (com os Baús do Acaso abertos, se o empate do banimento persistiu). */
export function EndgameRoundSummary({ record, index, inStage = false, opening = false, onOpened }: Readonly<EndgameRoundSummaryProps>) {
  const { playersById, state } = useGame();
  const banished = record.banishedPlayerId ? playersById.get(record.banishedPlayerId) : undefined;
  const ends = record.endgameVotes.filter((v) => v.choice === 'END_GAME').length;
  // Temporadas simuladas: a 1ª rodada é a última mesa redonda; as seguintes, o Fogo da Verdade.
  const simulated = state.season.mode !== 'MANUAL';
  const lastTable = simulated && index === 1 && ends === 0;
  const title = roundTitle({ inStage, simulated, lastTable, index, ends, total: record.endgameVotes.length });
  const chests = record.chests ?? [];

  return (
    <div className={inStage ? styles.formStack : styles.section}>
      {!opening && (
        <div className={styles.result}>
          {banished && <Portrait name={banished.name} imageUrl={banished.imageUrl} status="BANISHED" size="lg" hideName />}
          <div className={styles.resultText}>
            {title && <p className={styles.resultTitle}>{title}</p>}
            {banished ? (
              <p>
                {banished.name} banido(a) · <BanishedRole player={banished} traitorClass={styles.traitorText} faithfulClass={styles.faithfulText} />
              </p>
            ) : (
              <p className={styles.resultMeta}>Unanimidade: o jogo acabou.</p>
            )}
            {chests.length > 0 && <p className={styles.resultMeta}>O empate persistiu e o baú vazio decidiu.</p>}
          </div>
        </div>
      )}
      {chests.length > 0 && <OpenedChests chests={chests} opening={opening} onOpened={onOpened} />}
    </div>
  );
}

interface EndgameRoundFormProps {
  roundNumber: number;
  /** Se quem sair revela o papel, até alguém mudar. */
  revealByDefault: boolean;
  onBanished: OnBanished;
}

/** Sem banimento na rodada (ainda não, ou unânime por encerrar): a arte não mostra votos. */
const NO_VOTES: VoteDraft[] = [];

function EndgameRoundForm({ roundNumber, revealByDefault, onBanished }: Readonly<EndgameRoundFormProps>) {
  const { state, seasonId, refresh } = useGame();
  const { phases } = useServices();
  const players = state.activePlayers;
  const [choices, setChoices] = useState<Record<string, EndgameChoice>>({});
  const ballot = useBallot(players.map((p) => p.id), revealByDefault);

  const everyoneVoted = players.every((p) => choices[p.id]);
  const unanimous = everyoneVoted && players.every((p) => choices[p.id] === 'END_GAME');
  const needsBanishment = everyoneVoted && !unanimous;
  const { banishedId } = ballot;
  // A arte acompanha a rodada que está sendo marcada: as escolhas avisam que ela começou (a arte não as mostra)
  // e, se houver banimento, os votos dele aparecem.
  useShareEndgameChoices(choices);
  useShareVotes(needsBanishment ? ballot.votes : NO_VOTES);

  const save = useAction((input: EndgameRoundTableInput) => phases.endgameRoundTable(seasonId, input), {
    success: (r) => (r.banishedPlayerId ? 'Rodada registrada' : 'Jogo encerrado'),
  });

  function drawChoices() {
    setChoices(Object.fromEntries(players.map((p) => [p.id, gameRng() < 0.5 ? 'END_GAME' : 'BANISH_AGAIN'])));
  }

  /** Quem sai nesta rodada: com os Baús do Acaso abertos, quem tirou o baú vazio. */
  function banishedFor(chests?: ChestDraft[]): string | null {
    if (chests) return emptyChestOwner(chests) ?? null;
    return needsBanishment ? banishedId : null;
  }

  async function handleSubmit(chests?: ChestDraft[]): Promise<boolean> {
    const record = await save.run({
      endgameVotes: players.map((p) => ({ voterId: p.id, choice: choices[p.id] })),
      banishedPlayerId: banishedFor(chests),
      votes: needsBanishment ? ballot.votes : [],
      chests,
      ...(needsBanishment && { revealRole: ballot.revealRole }),
    });
    if (!record) return false;
    const banished = players.find((p) => p.id === record.banishedPlayerId);
    if (banished) onBanished(banishmentOf(banished, record), !!chests);
    setChoices({});
    ballot.reset();
    refresh();
    return true;
  }

  return (
    <div className={styles.formStack} style={{ marginTop: '1.2rem' }}>
      <div className={styles.drawBar} style={{ justifyContent: 'space-between', marginBottom: 0 }}>
        <h3 className={styles.sectionTitle}>Rodada {roundNumber}</h3>
        <Button variant="ghost" size="sm" onClick={drawChoices}>
          Sortear escolhas
        </Button>
      </div>
      <ul className={styles.choiceList}>
        {players.map((p) => (
          <li key={p.id} className={styles.choiceRow}>
            <Portrait name={p.name} imageUrl={p.imageUrl} size="xs" hideName />
            <div>
              <p className={styles.choiceName}>{p.name}</p>
              <div className={styles.toggle}>
                <button type="button" aria-pressed={choices[p.id] === 'END_GAME'} onClick={() => setChoices({ ...choices, [p.id]: 'END_GAME' })}>
                  Encerrar
                </button>
                <button type="button" className={styles.banish} aria-pressed={choices[p.id] === 'BANISH_AGAIN'} onClick={() => setChoices({ ...choices, [p.id]: 'BANISH_AGAIN' })}>
                  Banir de novo
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {needsBanishment && (
        <BanishmentPicker
          players={players}
          ballot={ballot}
          chests={(tied) => <ChestsOfChance key={tied.map((p) => p.id).join('|')} tied={tied} pending={save.pending} onOpen={handleSubmit} />}
        />
      )}

      {!(needsBanishment && ballot.byChests) && (
        <div className={styles.submitRow}>
          <span className={styles.muted}>{everyoneVoted ? '' : `${Object.keys(choices).length}/${players.length} votaram`}</span>
          <Button pending={save.pending} disabled={!everyoneVoted || (needsBanishment && !banishedId)} onClick={fireAndForget(() => handleSubmit())}>
            {unanimous ? 'Encerrar o jogo' : 'Registrar rodada'}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Título da rodada: dentro do bloco da etapa, só o placar do fogo; fora, a etapa (ou "Rodada n" no modo manual). */
function roundTitle(r: { inStage: boolean; simulated: boolean; lastTable: boolean; index: number; ends: number; total: number }): string | null {
  const score = `${r.ends}/${r.total} para encerrar`;
  if (r.inStage) return r.lastTable ? null : `${r.ends} de ${r.total} para encerrar`;
  if (!r.simulated) return `Rodada ${r.index}: ${score}`;
  return r.lastTable ? 'A última mesa redonda' : `Fogo da Verdade: ${score}`;
}
