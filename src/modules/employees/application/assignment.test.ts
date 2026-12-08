import { describe, expect, it } from 'vitest';
import {
  ACTIVE_UNITS,
  ORG,
  makeOrganizationReader,
  unit,
} from '../../../../tests/helpers/organization-reader-fake';
import {
  Employee,
  type NewEmployeeProps,
} from '../domain/entities/employee.entity';
import {
  AssignmentInactiveError,
  AssignmentNotFoundError,
} from '../domain/errors/employee.error';
import { assertAssignable, loadAssignmentNames } from './assignment';
import type { EmployeeView } from './port/employee.repository.port';

const NOW = new Date('2026-12-14T15:00:00.000Z');

const PROPS: NewEmployeeProps = {
  employeeCode: null,
  documentType: 'DNI',
  documentNumber: '40506070',
  firstNames: 'MARIA ELENA',
  lastNameFather: 'QUISPE',
  lastNameMother: 'ROJAS',
  sex: null,
  birthDate: null,
  maritalStatus: null,
  nationality: 'PERUANA',
  corporateEmail: 'maria.quispe@empresa.pe',
  personalEmail: null,
  phone: null,
  address: null,
  ubigeoId: null,
  hireDate: new Date('2026-08-17T00:00:00.000Z'),
  hasChildrenUnder18: false,
  essaludLifeInsurance: false,
  photoUrl: null,
  branchId: null,
  positionId: null,
  divisionId: null,
};

const employee = (over: Partial<NewEmployeeProps> = {}) =>
  Employee.create({ ...PROPS, ...over }, 'emp-1', NOW);

const view = (id: string, over: Partial<EmployeeView> = {}): EmployeeView => ({
  ...employee(),
  id,
  updatedAt: NOW,
  ...over,
});

describe('assertAssignable (D2 y D3)', () => {
  it('sin asignación no consulta organization', async () => {
    const { reader, findUnits } = makeOrganizationReader();

    await assertAssignable(reader, employee());

    expect(findUnits).not.toHaveBeenCalled();
  });

  it('acepta sede, puesto y división activos, consultando cada uno', async () => {
    const { reader, findUnits } = makeOrganizationReader();

    await assertAssignable(
      reader,
      employee({
        branchId: ORG.branch,
        positionId: ORG.position,
        divisionId: ORG.division,
      }),
    );

    expect(findUnits.mock.calls).toEqual([
      ['branch', [ORG.branch]],
      ['position', [ORG.position]],
      ['division', [ORG.division]],
    ]);
  });

  it('un id que organization no conoce: AssignmentNotFoundError', async () => {
    const { reader } = makeOrganizationReader({});

    await expect(
      assertAssignable(reader, employee({ positionId: ORG.position })),
    ).rejects.toThrow(new AssignmentNotFoundError('position', ORG.position));
  });

  it('una sede anulada se trata como inexistente, aunque siga activa', async () => {
    const { reader } = makeOrganizationReader({
      branch: [unit(ORG.branch, 'PLAYA LARCOMAR', { annulled: true })],
    });

    await expect(
      assertAssignable(reader, employee({ branchId: ORG.branch })),
    ).rejects.toBeInstanceOf(AssignmentNotFoundError);
  });

  it('una división inactiva: AssignmentInactiveError', async () => {
    const { reader } = makeOrganizationReader({
      division: [unit(ORG.division, 'ESTACIONAMIENTOS', { isActive: false })],
    });

    await expect(
      assertAssignable(reader, employee({ divisionId: ORG.division })),
    ).rejects.toThrow(new AssignmentInactiveError('division', ORG.division));
  });

  it('el id que ya tenía no se vuelve a consultar, aunque hoy esté inactivo (D3)', async () => {
    const { reader, findUnits } = makeOrganizationReader({
      branch: [unit(ORG.branch, 'PLAYA LARCOMAR', { isActive: false })],
    });
    const current = employee({ branchId: ORG.branch });

    await assertAssignable(
      reader,
      current.withPatch({ phone: '900' }),
      current,
    );

    expect(findUnits).not.toHaveBeenCalled();
  });

  it('un id nuevo sí se consulta, aunque el anterior fuera válido', async () => {
    const { reader, findUnits } = makeOrganizationReader();
    const current = employee({ branchId: ORG.branch });

    await assertAssignable(
      reader,
      current.withPatch({ branchId: ORG.otherBranch }),
      current,
    );

    expect(findUnits).toHaveBeenCalledWith('branch', [ORG.otherBranch]);
  });

  it('quitar la asignación con null no consulta', async () => {
    const { reader, findUnits } = makeOrganizationReader();
    const current = employee({ branchId: ORG.branch });

    await assertAssignable(
      reader,
      current.withPatch({ branchId: null }),
      current,
    );

    expect(findUnits).not.toHaveBeenCalled();
  });
});

describe('loadAssignmentNames', () => {
  it('una consulta por tipo, con los ids sin repetir', async () => {
    const { reader, findUnits } = makeOrganizationReader();
    const views = [
      view('a', { branchId: ORG.branch, positionId: ORG.position }),
      view('b', { branchId: ORG.branch }),
      view('c', { branchId: ORG.otherBranch, divisionId: ORG.division }),
    ];

    const names = await loadAssignmentNames(reader, views);

    expect(findUnits).toHaveBeenCalledTimes(3);
    expect(findUnits).toHaveBeenCalledWith('branch', [
      ORG.branch,
      ORG.otherBranch,
    ]);
    expect(names.branch.get(ORG.branch)).toBe('PLAYA LARCOMAR');
    expect(names.branch.get(ORG.otherBranch)).toBe('PLAYA JOCKEY');
    expect(names.position.get(ORG.position)).toBe('CAJERO');
    expect(names.division.get(ORG.division)).toBe('ESTACIONAMIENTOS');
  });

  it('si nadie tiene asignación, no consulta', async () => {
    const { reader, findUnits } = makeOrganizationReader();

    const names = await loadAssignmentNames(reader, [view('a'), view('b')]);

    expect(findUnits).not.toHaveBeenCalled();
    expect(names.branch.size).toBe(0);
  });

  it('una página vacía no consulta', async () => {
    const { reader, findUnits } = makeOrganizationReader(ACTIVE_UNITS);

    await loadAssignmentNames(reader, []);

    expect(findUnits).not.toHaveBeenCalled();
  });
});
