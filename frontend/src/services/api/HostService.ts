import type { HostPersona } from '../../domain/enums';
import type { Host } from '../../domain/models';
import type { IHttpClient } from '../http/HttpClient';
import { ResourceService } from '../http/ResourceService';

export interface HostInput {
  name: string;
  imageUrl?: string | null;
  persona: HostPersona;
}

/** Os apresentadores da biblioteca de quem está logado. */
export interface IHostService {
  list(): Promise<Host[]>;
  create(input: HostInput): Promise<Host>;
  update(id: string, input: Partial<HostInput>): Promise<Host>;
  remove(id: string): Promise<void>;
}

export class HostService extends ResourceService<Host, HostInput> implements IHostService {
  constructor(http: IHttpClient) {
    super(http, '/hosts');
  }

  list() {
    return this.listWhere();
  }
}
