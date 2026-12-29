import { CreateHostUseCase, DeleteHostUseCase, ListHostsUseCase, UpdateHostUseCase } from '../../../application/use-cases/host/HostUseCases';
import { endpoint, Handlers, RoutesOf } from '../endpoint';
import { createHostBody, hostIdParams, updateHostBody } from '../validators/schemas';

export interface HostUseCases {
  create: CreateHostUseCase;
  list: ListHostsUseCase;
  update: UpdateHostUseCase;
  remove: DeleteHostUseCase;
}

/** Biblioteca de apresentadores (Minha Área). */
export function hostController(h: HostUseCases): Handlers<RoutesOf<'hosts'>> {
  return {
    'hosts.create': endpoint(h.create, { body: createHostBody, identity: 'ownerId', status: 201 }),
    'hosts.list': endpoint(h.list, { identity: 'ownerId' }),
    'hosts.update': endpoint(h.update, { params: hostIdParams, body: updateHostBody }),
    'hosts.remove': endpoint(h.remove, { params: hostIdParams, status: 204 }),
  };
}
