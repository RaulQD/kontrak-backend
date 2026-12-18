import { describe, expect, it } from 'vitest';
import {
  ACTIVE_UNITS,
  ORG,
  makeOrganizationReader,
} from '../../../../../tests/helpers/organization-reader-fake';
import { NO_ASSIGNMENT_NAMES, loadAssignmentNames } from '../assignment';
import type { EmployeeView } from '../port/employee.repository.port';
import { toEmployeeOutput } from './employee.dto';

const makeView = (over: Partial<EmployeeView> = {}): EmployeeView => ({
  id: '7d0b6c0e-0a0e-4f9b-9a57-2f4b6d1c3e10',
  employeeCode: 'E-0001',
  documentType: 'DNI',
  documentNumber: '40506070',
  firstNames: 'MARIA ELENA',
  lastNameFather: 'QUISPE',
  lastNameMother: 'ROJAS',
  sex: 'FEMENINO',
  birthDate: new Date('1990-05-10'),
  maritalStatus: 'SOLTERO',
  nationality: 'PERUANA',
  corporateEmail: 'maria.quispe@empresa.pe',
  personalEmail: null,
  phone: '999111222',
  address: 'AV. AREQUIPA 123',
  ubigeoId: '150101',
  hireDate: new Date('2026-08-01'),
  terminationDate: null,
  status: 'ACTIVO',
  terminationReason: null,
  photoUrl: null,
  branchId: null,
  positionId: null,
  divisionId: null,
  createdAt: new Date('2026-08-17T15:30:00.000Z'),
  updatedAt: new Date('2026-08-18T09:00:00.000Z'),
  deletedAt: null,
  ...over,
});

const SENSITIVE = {
  hasChildrenUnder18: true,
  essaludLifeInsurance: false,
  terminationReasonDetail: 'Presentó su carta de renuncia',
};

describe('toEmployeeOutput', () => {
  it('formatea las columnas @db.Date como YYYY-MM-DD, sin correrse un día', () => {
    const output = toEmployeeOutput(
      makeView({ terminationDate: new Date('2026-12-31') }),
      false,
      NO_ASSIGNMENT_NAMES,
    );

    expect(output.hireDate).toBe('2026-08-01');
    expect(output.birthDate).toBe('1990-05-10');
    expect(output.terminationDate).toBe('2026-12-31');
  });

  it('deja en null las fechas que no existen', () => {
    const output = toEmployeeOutput(
      makeView({ birthDate: null }),
      false,
      NO_ASSIGNMENT_NAMES,
    );

    expect(output.birthDate).toBeNull();
    expect(output.terminationDate).toBeNull();
  });

  it('createdAt y updatedAt salen en ISO con hora', () => {
    const output = toEmployeeOutput(makeView(), false, NO_ASSIGNMENT_NAMES);

    expect(output.createdAt).toBe('2026-08-17T15:30:00.000Z');
    expect(output.updatedAt).toBe('2026-08-18T09:00:00.000Z');
  });

  it('calcula fullName con la fórmula del dominio', () => {
    expect(
      toEmployeeOutput(makeView(), false, NO_ASSIGNMENT_NAMES).fullName,
    ).toBe('MARIA ELENA QUISPE ROJAS');
  });

  it('sin permiso omite las claves sensibles aunque la vista las traiga', () => {
    // Segunda barrera: aunque el repositorio se equivoque de select, no salen.
    const output = toEmployeeOutput(
      makeView(SENSITIVE),
      false,
      NO_ASSIGNMENT_NAMES,
    );

    expect(output).not.toHaveProperty('hasChildrenUnder18');
    expect(output).not.toHaveProperty('essaludLifeInsurance');
    expect(output).not.toHaveProperty('terminationReasonDetail');
    expect(JSON.stringify(output)).not.toMatch(
      /hasChildrenUnder18|essaludLifeInsurance|terminationReasonDetail/,
    );
  });

  it('con permiso incluye las claves sensibles con su valor, también false', () => {
    const output = toEmployeeOutput(
      makeView(SENSITIVE),
      true,
      NO_ASSIGNMENT_NAMES,
    );

    expect(output.hasChildrenUnder18).toBe(true);
    expect(output.essaludLifeInsurance).toBe(false);
    expect(output.terminationReasonDetail).toBe(
      'Presentó su carta de renuncia',
    );
  });

  it('el motivo del cese sale sin permiso sensible; el detalle no (US-022, D13)', () => {
    const output = toEmployeeOutput(
      makeView({ ...SENSITIVE, terminationReason: 'RENUNCIA' }),
      false,
      NO_ASSIGNMENT_NAMES,
    );

    expect(output.terminationReason).toBe('RENUNCIA');
    expect(output).not.toHaveProperty('terminationReasonDetail');
  });

  it('con permiso pero sin los campos en la vista falla, en vez de omitirlos en silencio', () => {
    expect(() =>
      toEmployeeOutput(makeView(), true, NO_ASSIGNMENT_NAMES),
    ).toThrow('La lectura con permiso sensible no trajo los campos sensibles');
  });
});

describe('toEmployeeOutput: asignación vigente (TASK-09, D5)', () => {
  it('sin asignación, branch, position y division salen en null', () => {
    const output = toEmployeeOutput(makeView(), false, NO_ASSIGNMENT_NAMES);

    expect(output).toMatchObject({
      branch: null,
      position: null,
      division: null,
    });
  });

  it('con asignación, cada una sale con id y nombre', async () => {
    const view = makeView({
      branchId: ORG.branch,
      positionId: ORG.position,
      divisionId: ORG.division,
    });
    const { reader } = makeOrganizationReader(ACTIVE_UNITS);
    const names = await loadAssignmentNames(reader, [view]);

    const output = toEmployeeOutput(view, false, names);

    expect(output).toMatchObject({
      branch: { id: ORG.branch, name: 'PLAYA LARCOMAR' },
      position: { id: ORG.position, name: 'CAJERO' },
      division: { id: ORG.division, name: 'ESTACIONAMIENTOS' },
    });
  });

  it('no repite branchId, positionId ni divisionId en la salida', () => {
    const output = toEmployeeOutput(makeView(), false, NO_ASSIGNMENT_NAMES);

    expect(output).not.toHaveProperty('branchId');
    expect(output).not.toHaveProperty('positionId');
    expect(output).not.toHaveProperty('divisionId');
  });

  it('si falta el nombre de un id asignado, falla en vez de inventarlo', () => {
    expect(() =>
      toEmployeeOutput(
        makeView({ branchId: ORG.branch }),
        false,
        NO_ASSIGNMENT_NAMES,
      ),
    ).toThrow(`La lectura de organization no trajo branch ${ORG.branch}`);
  });
});
