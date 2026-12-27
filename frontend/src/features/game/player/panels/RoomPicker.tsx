import { castleRoom } from '@traitors/shared';
import { useServices } from '../../../../app/services';
import { Portrait } from '../../../../components/player/Portrait';
import { Button } from '../../../../components/ui/Button';
import type { PlayerView, RoomId } from '../../../../domain/models';
import { useAction } from '../../../../hooks/useAction';
import { fireAndForget } from '../../../../lib/async';
import { useGame } from '../../context/GameContext';
import styles from '../Player.module.css';

type Rooms = NonNullable<PlayerView['rooms']>;

/** Quantas pessoas: "1 pessoa", "3 pessoas". */
const peopleCount = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;

/** Trocas de cômodo que restam neste momento. */
function movesText(n: number): string {
  if (n === 0) return 'Você não pode mais trocar de cômodo neste momento.';
  return n === 1 ? 'Você ainda pode trocar de cômodo 1 vez.' : `Você ainda pode trocar de cômodo ${n} vezes.`;
}

/**
 * Antes de conversar, aonde ir: os cômodos abertos neste momento. Com as dicas ligadas, dá para saber
 * quantos estão em cada um e reconhecer uma voz da porta; sem elas, só entrando.
 */
export function RoomPicker({ rooms, onDone, onCancel }: Readonly<{ rooms: Rooms; onDone: () => void; onCancel?: () => void }>) {
  const { seasonId, refresh, playersById } = useGame();
  const { simulation } = useServices();
  const enter = useAction((roomId: RoomId) => simulation.enterRoom(seasonId, roomId));
  const hints = rooms.open.some((r) => r.count !== null);

  async function go(roomId: RoomId) {
    if (!(await enter.run(roomId))) return;
    onDone();
    refresh();
  }

  return (
    <section className={styles.panel}>
      <h3 className={styles.panelTitle}>{rooms.currentId ? 'Trocar de cômodo' : 'Aonde você vai?'}</h3>
      <p className={styles.panelHint}>
        Os outros estão espalhados pelo castelo, e você só conversa com quem estiver no mesmo cômodo.{' '}
        {hints ? 'Da porta, dá para saber quantos estão lá dentro e reconhecer uma voz.' : 'Quem está em cada cômodo você só descobre entrando.'}{' '}
        {rooms.currentId ? movesText(rooms.movesLeft) : ''}
      </p>
      <ul className={styles.rooms}>
        {rooms.open.map((choice) => {
          const room = castleRoom(choice.id);
          const voice = choice.voiceId ? playersById.get(choice.voiceId) : undefined;
          const current = choice.id === rooms.currentId;
          return (
            <li key={room.id}>
              <button type="button" className={styles.room} disabled={current || enter.pending} aria-current={current || undefined} onClick={fireAndForget(() => go(room.id))}>
                <span className={styles.roomHead}>
                  <span className={styles.roomName}>{room.name}</span>
                  {room.outdoor && <span className={styles.roomTag}>Exterior</span>}
                  {current && <span className={styles.roomTag}>Você está aqui</span>}
                </span>
                <span className={styles.roomText}>{room.description}</span>
                {choice.count !== null && (
                  <span className={styles.roomHint}>
                    {voice && <Portrait name={voice.name} imageUrl={voice.imageUrl} size="xs" hideName />}
                    <span>
                      {peopleCount(choice.count)}
                      {voice ? ` · dá para ouvir a voz de ${voice.name}` : ''}
                    </span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {onCancel && (
        <div className={styles.panelActions}>
          <Button variant="quiet" onClick={onCancel}>
            Ficar onde estou
          </Button>
        </div>
      )}
    </section>
  );
}

/** Onde você está (e o botão de trocar de cômodo, enquanto houver trocas). */
export function RoomHere({ roomId, movesLeft, onMove }: Readonly<{ roomId: RoomId; movesLeft: number; onMove: () => void }>) {
  const room = castleRoom(roomId);
  return (
    <div className={styles.roomHere}>
      <p>
        Você está em: <strong>{room.name}</strong>
        {room.outdoor ? ' (exterior)' : ''}
      </p>
      <Button size="sm" variant="ghost" disabled={movesLeft === 0} onClick={onMove} title={movesText(movesLeft)}>
        {movesLeft === 0 ? 'Sem trocas de cômodo' : `Trocar de cômodo (${movesLeft})`}
      </Button>
    </div>
  );
}
