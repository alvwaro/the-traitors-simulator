import { useState } from 'react';
import { useServices } from '../../../../app/services';
import { Portrait } from '../../../../components/player/Portrait';
import { PortraitGrid } from '../../../../components/player/PortraitGrid';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';
import { HumanAction, SUBJECT_ACTIONS, TOWER_ACTIONS } from '../../../../domain/enums';
import { humanActionGroups, humanActionLabel } from '../../../../domain/labels';
import type { Player, PlayerView } from '../../../../domain/models';
import { useAction } from '../../../../hooks/useAction';
import { RoomPicker, RoomHere } from './RoomPicker';
import { fireAndForget } from '../../../../lib/async';
import { cx } from '../../../../lib/cx';
import { useGame } from '../../context/GameContext';
import { othersThan } from '../useDecision';
import styles from '../Player.module.css';

/**
 * Conversar com alguém (ou, na torre, debater com os outros traidores). Cada fala gasta uma conversa.
 * Com os cômodos do castelo, primeiro você escolhe aonde ir e só fala com quem estiver lá.
 */
export function TalkPanel({ me }: Readonly<{ me: PlayerView }>) {
  const { state, seasonId, refresh, playersById } = useGame();
  const { simulation } = useServices();
  const [targetId, setTargetId] = useState<string | null>(null);
  const [action, setAction] = useState<HumanAction | null>(null);
  const [moving, setMoving] = useState(false);
  const talk = useAction((target: string, chosen: HumanAction, subject: string | null, allianceId?: string | null) => simulation.interact(seasonId, target, chosen, subject, allianceId));
  const rooms = me.towerTalk ? null : (me.rooms ?? null);
  const here = rooms ? new Set(rooms.hereIds) : null;
  const people = othersThan(state, me).filter((p) => (!me.towerTalk || me.fellowTraitorIds.includes(p.id)) && (!here || here.has(p.id)));
  const target = targetId ? playersById.get(targetId) : undefined;
  // De quem se pode falar: na torre, só fiéis; fora dela, qualquer um além de você e de quem ouve.
  const subjects = othersThan(state, me).filter((p) => p.id !== targetId && (!me.towerTalk || !me.fellowTraitorIds.includes(p.id)));

  function close() {
    setTargetId(null);
    setAction(null);
  }

  async function run(chosen: HumanAction, subject: string | null = null, allianceId?: string | null) {
    if (!targetId) return;
    const result = await talk.run(targetId, chosen, subject, allianceId);
    close();
    if (result) refresh();
  }

  // Aliança: com alguma aliança sua sem essa pessoa, você escolhe para qual chamar (ou uma nova, só vocês dois).
  const groupsFor = (id: string | null) => me.alliances.filter((g) => !!id && !g.memberIds.includes(id));

  function choose(chosen: HumanAction) {
    if (SUBJECT_ACTIONS.includes(chosen) || (chosen === 'ALLIANCE' && groupsFor(targetId).length > 0)) setAction(chosen);
    else void run(chosen);
  }

  if (rooms && (!rooms.currentId || moving)) {
    return <RoomPicker rooms={rooms} onDone={() => setMoving(false)} onCancel={rooms.currentId ? () => setMoving(false) : undefined} />;
  }

  let hint = 'Clique na foto de alguém para falar com ele(a). O que você diz em público chega a quem estiver ouvindo, e os amigos (e inimigos) de quem você citar reagem.';
  if (me.towerTalk) hint = 'Debata com os outros traidores quem morre ou quem recrutar. Quem você convencer vota com você esta noite.';
  else if (rooms) hint = 'Clique na foto de quem está aqui para falar com ele(a). Só quem está no cômodo ouve o que você diz.';

  return (
    <section className={cx(styles.panel, me.towerTalk && styles.tower)}>
      <h3 className={styles.panelTitle}>{me.towerTalk ? 'Debate na torre' : 'Conversar'}</h3>
      {me.towerTalk && <TowerIntents me={me} playersById={playersById} />}
      {rooms?.currentId && <RoomHere roomId={rooms.currentId} movesLeft={rooms.movesLeft} onMove={() => setMoving(true)} />}
      <p className={styles.panelHint}>
        {hint} Restam {me.interactionsLeft} {me.interactionsLeft === 1 ? 'conversa' : 'conversas'}.
      </p>
      {people.length ? (
        <PortraitGrid items={people} size="sm" onToggle={setTargetId} caption={(p) => (me.fellowTraitorIds.includes(p.id) ? 'Traidor(a)' : null)} />
      ) : (
        <p className={styles.panelHint}>Não há ninguém aqui com quem conversar.</p>
      )}

      <Modal
        open={!!target}
        wide={!action}
        title={modalTitle(target, action)}
        onClose={close}
        footer={
          <Button variant="quiet" onClick={action ? () => setAction(null) : close}>
            {action ? 'Voltar' : 'Cancelar'}
          </Button>
        }
      >
        {target && !action && <ActionMenu me={me} target={target} disabled={talk.pending} onChoose={choose} />}
        {target && action === 'ALLIANCE' && (
          <AllianceChoice groups={groupsFor(target.id)} playersById={playersById} disabled={talk.pending} onChoose={(allianceId) => void run('ALLIANCE', null, allianceId)} />
        )}
        {target && action && action !== 'ALLIANCE' && (
          <>
            <p className={styles.panelHint}>{humanActionLabel[action].hint}</p>
            <PortraitGrid items={subjects} size="xs" onToggle={fireAndForget((id) => run(action, id))} isDisabled={() => talk.pending} />
          </>
        )}
      </Modal>
    </section>
  );
}

function modalTitle(target: Player | undefined, action: HumanAction | null): string {
  if (!target) return '';
  if (action === 'ALLIANCE') return `Chamar ${target.name}: para qual aliança?`;
  return action ? `${humanActionLabel[action].label}: de quem?` : `Falar com ${target.name}`;
}

/** Uma aliança tem até 5 pessoas (contando você). */
const ALLIANCE_MAX = 5;

/**
 * Para qual aliança chamar: uma nova, só vocês dois, ou uma das suas (com quem já está nela). Suas alianças são
 * secretas: não há limite de quantas você pode ter.
 */
function AllianceChoice({ groups, playersById, disabled, onChoose }: Readonly<{ groups: PlayerView['alliances']; playersById: Map<string, Player>; disabled: boolean; onChoose: (allianceId: string | null) => void }>) {
  return (
    <div className={styles.allianceChoice}>
      <p className={styles.panelHint}>Cada aliança é um grupo à parte e secreto: ninguém sabe em quantas você está.</p>
      <button type="button" className={styles.allianceOption} disabled={disabled} onClick={() => onChoose(null)}>
        <span className={styles.actionLabel}>Uma aliança nova</span>
        <span className={styles.actionHint}>Só vocês dois.</span>
      </button>
      {groups.map((g) => {
        const members = g.memberIds.flatMap((id) => playersById.get(id) ?? []);
        const full = g.memberIds.length + 1 >= ALLIANCE_MAX;
        return (
          <button key={g.id} type="button" className={styles.allianceOption} disabled={disabled || full} onClick={() => onChoose(g.id)}>
            <span className={styles.allianceFaces}>
              {members.map((p) => (
                <Portrait key={p.id} name={p.name} imageUrl={p.imageUrl} size="xs" hideName />
              ))}
            </span>
            <span className={styles.actionLabel}>Com {members.map((p) => p.name).join(', ')}</span>
            <span className={styles.actionHint}>{full ? 'Já está cheia (5 pessoas).' : 'Para a aliança que vocês já têm.'}</span>
          </button>
        );
      })}
    </div>
  );
}

/** O que dá para dizer, em quatro colunas (ataque, apoio, conversa, torre). */
function ActionMenu({ me, target, disabled, onChoose }: Readonly<{ me: PlayerView; target: Player; disabled: boolean; onChoose: (a: HumanAction) => void }>) {
  const allowed = (a: HumanAction) => me.allowedActions.includes(a) && TOWER_ACTIONS.includes(a) === me.towerTalk;
  const groups = humanActionGroups.map((g) => ({ ...g, actions: g.actions.filter(allowed) })).filter((g) => g.actions.length > 0);
  return (
    <div className={styles.actions}>
      <div className={styles.actionsHead}>
        <Portrait name={target.name} imageUrl={target.imageUrl} size="sm" hideName />
      </div>
      <div className={styles.actionColumns}>
        {groups.map((group) => (
          <div key={group.key} className={cx(styles.actionColumn, styles[`group-${group.key}`])}>
            <h4 className={styles.actionGroup}>{group.label}</h4>
            {group.actions.map((a) => (
              <button key={a} type="button" className={cx(styles.action, styles[`action-${a}`])} disabled={disabled} onClick={() => onChoose(a)}>
                <span className={styles.actionLabel}>{humanActionLabel[a].label}</span>
                <span className={styles.actionHint}>{humanActionLabel[a].hint}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Na torre: o que cada parceiro pretende esta noite e por quê. */
function TowerIntents({ me, playersById }: Readonly<{ me: PlayerView; playersById: Map<string, Player> }>) {
  if (!me.towerIntents.length) return null;
  return (
    <ul className={styles.intents}>
      {me.towerIntents.map((intent) => {
        const partner = playersById.get(intent.traitorId);
        const victim = playersById.get(intent.targetId);
        if (!partner || !victim) return null;
        return (
          <li key={intent.traitorId} className={cx(styles.intent, intent.pledged && styles.intentPledged)}>
            <Portrait name={partner.name} imageUrl={partner.imageUrl} size="xs" hideName />
            <span>
              <strong>{partner.name}</strong> quer <strong>{victim.name}</strong>: {intent.reason}.
            </span>
            <Portrait name={victim.name} imageUrl={victim.imageUrl} size="xs" hideName />
          </li>
        );
      })}
    </ul>
  );
}
