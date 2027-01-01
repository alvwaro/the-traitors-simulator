import { rivalryTargets, type RivalryMove } from '@traitors/shared';
import { useState } from 'react';
import { useServices } from '../../../../app/services';
import { Portrait } from '../../../../components/player/Portrait';
import { PortraitGrid } from '../../../../components/player/PortraitGrid';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';
import type { Player, PlayerView } from '../../../../domain/models';
import { useAction } from '../../../../hooks/useAction';
import { fireAndForget } from '../../../../lib/async';
import { cx } from '../../../../lib/cx';
import { useGame } from '../../context/GameContext';
import { useDrama } from '../../drama/DramaContext';
import duel from '../../rivalry/Rivalry.module.css';
import { Versus } from '../../rivalry/Versus';
import { othersThan, toggleOne, useDecision, type OnResult } from '../useDecision';
import styles from '../Player.module.css';

interface Speech {
  move: RivalryMove;
  label: string;
  /** O que ela promete e o que arrisca (com o seu nome no embate, a conta muda). */
  hint: string;
  mine?: string;
  /** O botão de cada nome. */
  about: (name: string) => string;
  aboutMe?: string;
}

/** O que dá para dizer sobre um dos dois nomes. */
const SPEECHES: readonly Speech[] = [
  {
    move: 'DECLARE',
    label: 'Declarar o voto',
    hint: 'Diga agora quem você vai escrever. A mesa pesa a sua palavra e confere depois.',
    about: (name) => `Voto em ${name}`,
  },
  {
    move: 'PRESSURE',
    label: 'Virar a mesa',
    hint: 'Junte as acusações contra um dos dois. É o que mais muda votos, e o que mais rende inimigos.',
    about: (name) => `Contra ${name}`,
  },
  {
    move: 'DEFEND',
    label: 'Defender',
    hint: 'Peça que poupem um dos dois. Quem você defende não esquece; quem está do outro lado também não.',
    mine: 'Responda às acusações e peça que a mesa olhe para o outro lado.',
    about: (name) => `Defender ${name}`,
    aboutMe: 'Me defender',
  },
  {
    move: 'SWAP',
    label: 'Trocar um dos nomes',
    hint: 'Tire alguém da mira e ponha outra pessoa no lugar. Se ninguém comprar a ideia, o nome que entra pode ser o seu.',
    mine: 'Tire alguém da mira e ponha outra pessoa no lugar. Quem tenta salvar a própria pele convence menos.',
    about: (name) => `Tirar ${name}`,
    aboutMe: 'Tirar o meu nome',
  },
];

const CALM_HINT = 'Se a mesa ouvir, o embate acaba e cada um volta a votar em quem quiser.';

/** Os dois nomes do embate, na ordem em que foram ditos. */
const namesOf = (me: PlayerView, playersById: Map<string, Player>): Player[] => me.rivalry?.ids.flatMap((id) => playersById.get(id) ?? []) ?? [];

/**
 * Rivalidade Mortal: os votos da noite estão entre dois nomes, e você ainda pode mudar isso antes de votar. Cada fala
 * vale uma vez por mesa; quem decide se ela funciona é a mesa.
 */
export function RivalryPanel({ me }: Readonly<{ me: PlayerView }>) {
  const { seasonId, state, refresh, playersById } = useGame();
  const { simulation } = useServices();
  const drama = useDrama();
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const play = useAction((move: RivalryMove, targetId?: string, swapId?: string) => simulation.rivalry(seasonId, move, targetId, swapId));
  const names = namesOf(me, playersById);
  if (!me.rivalry || names.length < 2) return null;

  const { ids, used, playsLeft } = me.rivalry;
  const mine = ids.includes(me.playerId);
  const leaving = leavingId ? playersById.get(leavingId) : undefined;

  async function say(move: RivalryMove, targetId?: string, swapId?: string) {
    const done = await play.run(move, targetId, swapId);
    setLeavingId(null);
    if (!done) return;
    // No drama, a sua fala já aparece; as respostas vêm uma a uma.
    drama?.next();
    refresh();
  }

  const choose = (move: RivalryMove, id: string) => (move === 'SWAP' ? setLeavingId(id) : void say(move, id));

  return (
    <section className={cx(styles.panel, duel.panel)}>
      <h3 className={styles.panelTitle}>Rivalidade Mortal: a sua palavra</h3>
      <div className={duel.heads}>
        {names.map((p, side) => (
          <div key={p.id} className={side === 0 ? duel.left : duel.right}>
            <Portrait name={p.name} imageUrl={p.imageUrl} size="sm" caption={p.id === me.playerId ? 'Você' : undefined} />
          </div>
        ))}
        <p className={cx(styles.panelHint, duel.what)}>
          Os votos desta noite vão cair em um dos dois. Antes de votar, dá para mexer com a mesa: {playsLeft > 1 ? `você tem ${playsLeft} falas` : 'você ainda tem uma fala'}.
        </p>
      </div>
      <ul className={duel.lines}>
        {SPEECHES.map((speech) => (
          <SpeechLine
            key={speech.move}
            speech={speech}
            names={names}
            targets={rivalryTargets(speech.move, ids, me.playerId)}
            meId={me.playerId}
            mine={mine}
            used={used.includes(speech.move)}
            disabled={play.pending}
            onChoose={(id) => choose(speech.move, id)}
          />
        ))}
      </ul>
      <div className={duel.wholes}>
        <button type="button" className={duel.whole} disabled={play.pending || used.includes('CALM')} onClick={fireAndForget(() => say('CALM'))}>
          <span className={duel.label}>Pedir calma</span>
          <span className={duel.hint}>{used.includes('CALM') ? 'Você já tentou nesta mesa.' : CALM_HINT}</span>
        </button>
        <button type="button" className={duel.whole} disabled={play.pending} onClick={fireAndForget(() => say('SILENCE'))}>
          <span className={duel.label}>{used.length ? 'Ir para o voto' : 'Ficar em silêncio'}</span>
          <span className={duel.hint}>{used.length ? 'Você já disse o que tinha para dizer.' : 'Não dizer nada e ir direto para o voto.'}</span>
        </button>
      </div>

      <Modal
        open={!!leaving}
        title={leavingId === me.playerId ? 'Quem entra no seu lugar?' : `Quem entra no lugar de ${leaving?.name}?`}
        onClose={() => setLeavingId(null)}
        footer={
          <Button variant="quiet" onClick={() => setLeavingId(null)}>
            Cancelar
          </Button>
        }
      >
        <div className={duel.swap}>
          <p className={styles.panelHint}>Quanto mais a mesa já desconfia da pessoa, mais fácil ela aceitar a troca.</p>
          <PortraitGrid
            items={othersThan(state, me).filter((p) => !ids.includes(p.id))}
            size="sm"
            onToggle={fireAndForget((id) => say('SWAP', leavingId!, id))}
            isDisabled={() => play.pending}
          />
        </div>
      </Modal>
    </section>
  );
}

interface SpeechLineProps {
  speech: Speech;
  names: readonly Player[];
  /** Os nomes em que esta fala pode mirar. */
  targets: readonly string[];
  meId: string;
  mine: boolean;
  used: boolean;
  disabled: boolean;
  onChoose: (id: string) => void;
}

/** Uma fala: o que ela faz no meio e, de cada lado, o botão do nome que está daquele lado. */
function SpeechLine({ speech, names, targets, meId, mine, used, disabled, onChoose }: Readonly<SpeechLineProps>) {
  return (
    <li className={duel.line}>
      <div className={duel.what}>
        <span className={duel.label}>{speech.label}</span>
        <span className={duel.hint}>{used ? 'Você já disse isso nesta mesa.' : ((mine && speech.mine) || speech.hint)}</span>
      </div>
      {names.map(
        (p, side) =>
          targets.includes(p.id) && (
            <button key={p.id} type="button" className={cx(duel.pick, side === 0 ? duel.left : duel.right)} disabled={used || disabled} onClick={() => onChoose(p.id)}>
              {p.id === meId ? speech.aboutMe : speech.about(p.name)}
            </button>
          ),
      )}
    </li>
  );
}

/** O voto com o embate de pé: os dois nomes na frente. Dá para escrever outro, mas vai sozinho. */
export function DuelVotePanel({ me, onResult }: Readonly<{ me: PlayerView; onResult: OnResult }>) {
  const { state, playersById } = useGame();
  const declared = me.rivalry?.declaredId ? playersById.get(me.rivalry.declaredId) : undefined;
  // Quem declarou o voto já chega com o nome marcado (e pode mudar de ideia).
  const [target, setTarget] = useState<string | null>(declared?.id ?? null);
  const [elsewhere, setElsewhere] = useState(false);
  const { send, pending } = useDecision(onResult);
  const names = namesOf(me, playersById);
  const chosen = target ? playersById.get(target) : undefined;
  const toggle = (id: string) => setTarget(toggleOne(target, id));

  return (
    <section className={cx(styles.panel, duel.panel)}>
      <h3 className={styles.panelTitle}>Seu voto</h3>
      <p className={styles.panelHint}>
        {declared ? `Você declarou o voto em ${declared.name}, e a mesa vai conferir.` : 'A mesa vai escrever um destes dois nomes. Qual é o seu?'} Os outros votam ao mesmo tempo.
      </p>
      <Versus players={names} meId={me.playerId} pickedId={target} onPick={toggle} />
      {elsewhere && (
        <>
          <p className={styles.panelHint}>Fora do embate, o seu voto vai sozinho: ninguém mais deve escrever outro nome.</p>
          <PortraitGrid items={othersThan(state, me).filter((p) => !me.rivalry?.ids.includes(p.id))} size="sm" selectedIds={target ? [target] : []} onToggle={toggle} />
        </>
      )}
      <div className={styles.panelActions}>
        {!elsewhere && (
          <Button variant="quiet" onClick={() => setElsewhere(true)}>
            Votar em outra pessoa
          </Button>
        )}
        <Button pending={pending} disabled={!chosen} onClick={fireAndForget(() => send({ voteTargetId: target }))}>
          {chosen ? `Votar em ${chosen.name}` : 'Escolha um nome'}
        </Button>
      </div>
    </section>
  );
}
