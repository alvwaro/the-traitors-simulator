import { SimulationEvent } from '../entities';

export interface ISimulationEventRepository {
  findByDay(dayId: string): Promise<SimulationEvent[]>;
  createMany(events: readonly SimulationEvent[]): Promise<void>;
}
