import { randomUUID } from 'node:crypto';
import { GamePhase } from '../enums';
import { optionalText } from './values';

export interface DayPhaseProps {
  id: string;
  dayId: string;
  phase: GamePhase;
  notes: string | null;
  startedAt: Date;
  endedAt: Date | null;
}

/** Registro de uma fase dentro de um dia, com as interações anotadas. */
export class DayPhase {
  constructor(private readonly props: DayPhaseProps) {}

  static start(dayId: string, phase: GamePhase): DayPhase {
    return new DayPhase({ id: randomUUID(), dayId, phase, notes: null, startedAt: new Date(), endedAt: null });
  }

  get id(): string { return this.props.id; }
  get dayId(): string { return this.props.dayId; }
  get phase(): GamePhase { return this.props.phase; }
  get notes(): string | null { return this.props.notes; }

  writeNotes(notes: string | null): void {
    this.props.notes = optionalText(notes);
  }

  end(): void {
    // O relógio da máquina pode ser acertado para trás no meio da fase: ela nunca termina antes de começar.
    this.props.endedAt ??= new Date(Math.max(Date.now(), this.props.startedAt.getTime()));
  }

  /** A fase volta a ser a atual (o usuário retornou a ela). */
  reopen(): void {
    this.props.endedAt = null;
  }

  toJSON(): DayPhaseProps { return { ...this.props }; }
}
