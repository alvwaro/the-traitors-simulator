import { useServices } from '../../../../app/services';
import { Portrait } from '../../../../components/player/Portrait';
import { Button } from '../../../../components/ui/Button';
import type { PlayerView } from '../../../../domain/models';
import { useAction } from '../../../../hooks/useAction';
import { fireAndForget } from '../../../../lib/async';
import { cx } from '../../../../lib/cx';
import { useGame } from '../../context/GameContext';
import styles from '../Player.module.css';

type Invite = PlayerView['invites'][number];

/**
 * Personagens que chamaram você: para a aliança deles ou para votar junto na mesa de hoje.
 * Responder não gasta conversa.
 */
export function InvitesPanel({ me }: Readonly<{ me: PlayerView }>) {
  const { seasonId, refresh, playersById } = useGame();
  const { simulation } = useServices();
  const answer = useAction((invite: Invite, accept: boolean) => simulation.answerInvite(seasonId, invite.fromId, invite.groupId, accept, invite.kind));
  const votes = me.invites.some((i) => i.kind === 'VOTE');
  const alliances = me.invites.some((i) => i.kind !== 'VOTE');

  async function reply(invite: Invite, accept: boolean) {
    if (await answer.run(invite, accept)) refresh();
  }

  return (
    <section className={cx(styles.panel, styles.invites)}>
      <h3 className={styles.panelTitle}>{votes && !alliances ? 'Convite para votar junto' : 'Convites'}</h3>
      <p className={styles.panelHint}>
        {alliances && 'Cada aliança é um grupo à parte e secreto: você pode estar em quantas quiser, com gente diferente em cada. '}
        {votes && 'Voto combinado: quem chamou promete votar nesse nome (quase sempre cumpre) e repara se você votar em outra pessoa. '}
        Recusar magoa quem chamou; ignorar também.
      </p>
      {me.invites.map((invite) => {
        const inviter = playersById.get(invite.fromId);
        if (!inviter) return null;
        const target = invite.targetId ? playersById.get(invite.targetId) : undefined;
        const members = invite.memberIds.filter((id) => id !== invite.fromId).flatMap((id) => playersById.get(id) ?? []);
        const faces = invite.kind === 'VOTE' && target ? [inviter, target] : [inviter, ...members];
        return (
          <div key={`${invite.kind ?? 'ALLIANCE'}:${invite.fromId}:${invite.groupId ?? 'nova'}`} className={styles.invite}>
            <div className={styles.inviteFaces}>
              {faces.map((p) => (
                <Portrait key={p.id} name={p.name} imageUrl={p.imageUrl} size="xs" hideName />
              ))}
            </div>
            <p className={styles.inviteText}>
              <strong>{inviter.name}</strong> <InviteText invite={invite} members={members.map((p) => p.name)} target={target?.name} />
            </p>
            <div className={styles.inviteActions}>
              <Button variant="quiet" size="sm" pending={answer.pending} onClick={fireAndForget(() => reply(invite, false))}>
                Recusar
              </Button>
              <Button size="sm" pending={answer.pending} onClick={fireAndForget(() => reply(invite, true))}>
                {invite.kind === 'VOTE' ? 'Votar junto' : 'Aceitar'}
              </Button>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function InviteText({ invite, members, target }: Readonly<{ invite: Invite; members: string[]; target?: string }>) {
  if (invite.kind === 'VOTE') return <>quer que vocês votem juntos em {target ?? 'alguém'} na mesa de hoje.</>;
  return members.length > 0 ? <>chamou você para a aliança com {members.join(', ')}.</> : <>quer fechar uma aliança nova, só vocês dois.</>;
}
