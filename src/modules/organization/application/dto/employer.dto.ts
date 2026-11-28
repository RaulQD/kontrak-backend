import type {
  Employer,
  EmployerProps,
} from '../../domain/entities/employer.entity';

export type EmployerOutput = EmployerProps & { updatedAt: string };

/** PUT reemplaza todo: llegan los seis campos. */
export type UpdateEmployerInput = EmployerProps;

export const toEmployerOutput = (employer: Employer): EmployerOutput => ({
  ...employer.toProps(),
  updatedAt: employer.updatedAt.toISOString(),
});
