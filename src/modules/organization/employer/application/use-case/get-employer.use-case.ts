import { EmployerNotConfiguredError } from '../../domain/errors/employer.error';
import { EmployerOutput, toEmployerOutput } from '../dto/employer.dto';
import { IEmployerRepository } from '../port/employer.repository.port';

export class GetEmployerUseCase {
  constructor(private readonly employerRepository: IEmployerRepository) {}

  async execute(): Promise<EmployerOutput> {
    const employer = await this.employerRepository.find();
    if (!employer) throw new EmployerNotConfiguredError();

    return toEmployerOutput(employer);
  }
}
