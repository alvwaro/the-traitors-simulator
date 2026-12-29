import { Host, HostProps } from '../../../domain/entities';
import { IUseCase } from '../../contracts/IUseCase';
import { CreateHostInput, HostIdInput, OwnerInput, UpdateHostInput } from '../../dtos/LibraryDTOs';
import { IUnitOfWork, Repositories } from '../../ports/IUnitOfWork';
import { requireHost } from '../../services/libraryGuards';

export class ListHostsUseCase implements IUseCase<OwnerInput, HostProps[]> {
  constructor(private readonly repos: Repositories) {}

  async execute(input: OwnerInput): Promise<HostProps[]> {
    return (await this.repos.hosts.findAll(input.ownerId)).map((h) => h.toJSON());
  }
}

export class CreateHostUseCase implements IUseCase<CreateHostInput, HostProps> {
  constructor(private readonly repos: Repositories) {}

  async execute(input: CreateHostInput): Promise<HostProps> {
    const host = Host.create(input);
    await this.repos.hosts.create(host);
    return host.toJSON();
  }
}

/** A mudança vale também para as temporadas que ele(a) já apresenta (as falas já ditas continuam como foram). */
export class UpdateHostUseCase implements IUseCase<UpdateHostInput, HostProps> {
  constructor(private readonly uow: IUnitOfWork) {}

  execute(input: UpdateHostInput): Promise<HostProps> {
    return this.uow.run(async (repos) => {
      const host = await requireHost(repos, input.hostId);
      if (input.name !== undefined) host.rename(input.name);
      if (input.imageUrl !== undefined) host.changeImage(input.imageUrl);
      if (input.persona !== undefined) host.changePersona(input.persona);
      await repos.hosts.update(host);
      return host.toJSON();
    });
  }
}

/** Sai da biblioteca; as temporadas que ele(a) apresenta continuam com ele(a). */
export class DeleteHostUseCase implements IUseCase<HostIdInput, void> {
  constructor(private readonly uow: IUnitOfWork) {}

  execute(input: HostIdInput): Promise<void> {
    return this.uow.run(async (repos) => {
      await requireHost(repos, input.hostId);
      await repos.hosts.delete(input.hostId);
    });
  }
}
