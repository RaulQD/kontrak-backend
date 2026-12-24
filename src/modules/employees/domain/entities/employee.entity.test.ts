import { describe, expect, it } from 'vitest';
import {
  Employee,
  NewEmployeeProps,
  TerminationInput,
} from './employee.entity';
import {
  AssignmentInactiveError,
  AssignmentNotFoundError,
  EmployeeAlreadyTerminatedError,
  EmployeeNotFoundError,
  FutureTerminationDateError,
  InvalidEmployeeDataError,
} from '../errors/employee.error';
import type { EmployeeStatus } from '../types';

const NOW = new Date('2026-11-16T12:00:00.000Z');
const ID = '7d0b6c0e-0a0e-4f9b-9a57-2f4b6d1c3e10';

const makeProps = (over: Partial<NewEmployeeProps> = {}): NewEmployeeProps => ({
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
  phone: '999111222',
  address: 'AV. AREQUIPA 123',
  ubigeoId: null,
  hireDate: new Date('2026-08-17'),
  hasChildrenUnder18: false,
  essaludLifeInsurance: false,
  photoUrl: null,
  branchId: null,
  positionId: null,
  divisionId: null,
  ...over,
});

const makeEmployee = (over: Partial<NewEmployeeProps> = {}): Employee =>
  Employee.create(makeProps(over), ID, NOW);

describe('Employee', () => {
  describe('create', () => {
    it('nace ACTIVO, sin fecha de cese y sin anular', () => {
      const employee = makeEmployee();

      expect(employee.status).toBe('ACTIVO');
      expect(employee.terminationDate).toBeNull();
      expect(employee.isDeleted()).toBe(false);
    });

    it('rechaza un DNI que no tiene 8 dígitos', () => {
      expect(() => makeEmployee({ documentNumber: '1234567' })).toThrow(
        InvalidEmployeeDataError,
      );
    });

    it('rechaza un número de documento más largo que la columna (15)', () => {
      expect(() =>
        makeEmployee({ documentType: 'CE', documentNumber: 'A'.repeat(16) }),
      ).toThrow(InvalidEmployeeDataError);
    });

    it('rechaza un ubigeo que no tiene 6 dígitos', () => {
      expect(() => makeEmployee({ ubigeoId: '15010' })).toThrow(
        InvalidEmployeeDataError,
      );
    });
  });

  describe('correo corporativo (US-020c)', () => {
    it('se guarda sin espacios y en minúsculas', () => {
      expect(
        makeEmployee({ corporateEmail: '  Maria.Quispe@Empresa.PE ' })
          .corporateEmail,
      ).toBe('maria.quispe@empresa.pe');
    });

    it('es obligatorio: uno vacío o de solo espacios se rechaza', () => {
      expect(() => makeEmployee({ corporateEmail: '   ' })).toThrow(
        'El correo corporativo es obligatorio',
      );
    });

    it('withPatch también lo normaliza', () => {
      const editado = makeEmployee().withPatch({
        corporateEmail: ' Otro.Correo@Empresa.PE',
      });

      expect(editado.corporateEmail).toBe('otro.correo@empresa.pe');
    });
  });

  describe('withPatch', () => {
    it('cambia los nombres con las mismas claves que usa la entidad', () => {
      const patched = makeEmployee().withPatch({
        firstNames: 'ANA',
        lastNameFather: 'MAMANI',
      });

      expect(patched.firstNames).toBe('ANA');
      expect(patched.lastNameFather).toBe('MAMANI');
      expect(patched.lastNameMother).toBe('ROJAS');
    });

    it('solo cambia los campos enviados', () => {
      const patched = makeEmployee().withPatch({ phone: '987654321' });

      expect(patched.phone).toBe('987654321');
      expect(patched.address).toBe('AV. AREQUIPA 123');
      expect(patched.id).toBe(ID);
    });

    it('pone NULL cuando el campo llega en null', () => {
      const patched = makeEmployee().withPatch({ phone: null });

      expect(patched.phone).toBeNull();
    });

    it('no pisa el valor actual cuando la clave llega en undefined', () => {
      const patch = { phone: undefined } as unknown as { phone: string };

      const patched = makeEmployee().withPatch(patch);

      expect(patched.phone).toBe('999111222');
    });

    it('valida las invariantes sobre el resultado', () => {
      expect(() => makeEmployee().withPatch({ documentNumber: '12' })).toThrow(
        InvalidEmployeeDataError,
      );
    });

    it('no modifica la instancia original', () => {
      const original = makeEmployee();

      original.withPatch({ firstNames: 'ANA' });

      expect(original.firstNames).toBe('MARIA ELENA');
    });
  });

  describe('terminate (US-022)', () => {
    // Hoy en Lima, a medianoche UTC: lo calcula el caso de uso (D4).
    const TODAY = new Date('2026-12-16T00:00:00.000Z');
    const cese = (over: Partial<TerminationInput> = {}): TerminationInput => ({
      date: new Date('2026-12-15T00:00:00.000Z'),
      reason: 'RENUNCIA',
      reasonDetail: null,
      ...over,
    });
    const withStatus = (status: EmployeeStatus): Employee =>
      Employee.fromPersistence({ ...makeEmployee(), status });

    it('deja al colaborador CESADO con su fecha y su motivo', () => {
      const terminated = makeEmployee().terminate(
        cese({ reasonDetail: '  Presentó su carta de renuncia  ' }),
        TODAY,
      );

      expect(terminated).toMatchObject({
        status: 'CESADO',
        terminationDate: new Date('2026-12-15T00:00:00.000Z'),
        terminationReason: 'RENUNCIA',
        terminationReasonDetail: 'Presentó su carta de renuncia',
      });
    });

    it.each<EmployeeStatus>([
      'ACTIVO',
      'SUSPENDIDO',
      'VACACIONES',
      'SUBSIDIADO',
    ])('se puede cesar desde %s (D5)', (status) => {
      expect(withStatus(status).terminate(cese(), TODAY).status).toBe('CESADO');
    });

    it('no cesa dos veces: 409 con la fecha del cese original (D5)', () => {
      const cesado = makeEmployee().terminate(cese(), TODAY);

      expect(() => cesado.terminate(cese(), TODAY)).toThrow(
        EmployeeAlreadyTerminatedError,
      );
      expect(() => cesado.terminate(cese(), TODAY)).toThrow(
        'El colaborador ya está cesado desde el 2026-12-15',
      );
    });

    it('acepta la fecha de hoy y rechaza la de mañana (D4)', () => {
      expect(
        makeEmployee().terminate(cese({ date: TODAY }), TODAY).terminationDate,
      ).toEqual(TODAY);
      expect(() =>
        makeEmployee().terminate(
          cese({ date: new Date('2026-12-17T00:00:00.000Z') }),
          TODAY,
        ),
      ).toThrow(FutureTerminationDateError);
    });

    it('rechaza una fecha de cese anterior al ingreso', () => {
      expect(() =>
        makeEmployee().terminate(
          cese({ date: new Date('2026-08-01T00:00:00.000Z') }),
          TODAY,
        ),
      ).toThrow('La fecha de cese no puede ser anterior a la fecha de ingreso');
    });

    it('con OTRO exige el detalle; solo espacios cuenta como vacío (D2)', () => {
      for (const reasonDetail of [null, '   ']) {
        expect(() =>
          makeEmployee().terminate(
            cese({ reason: 'OTRO', reasonDetail }),
            TODAY,
          ),
        ).toThrow('Con el motivo OTRO, el detalle es obligatorio');
      }
      expect(
        makeEmployee().terminate(
          cese({ reason: 'OTRO', reasonDetail: 'Cierre de la playa' }),
          TODAY,
        ).terminationReasonDetail,
      ).toBe('Cierre de la playa');
    });

    it('el detalle tiene hasta 300 caracteres', () => {
      expect(() =>
        makeEmployee().terminate(
          cese({ reasonDetail: 'x'.repeat(301) }),
          TODAY,
        ),
      ).toThrow('El campo terminationReasonDetail excede 300 caracteres');
      expect(
        makeEmployee().terminate(cese({ reasonDetail: 'x'.repeat(300) }), TODAY)
          .terminationReasonDetail,
      ).toHaveLength(300);
    });

    it('no modifica la instancia original', () => {
      const original = makeEmployee();

      original.terminate(cese(), TODAY);

      expect(original).toMatchObject({
        status: 'ACTIVO',
        terminationDate: null,
        terminationReason: null,
      });
    });

    it('un colaborador que no está CESADO no puede tener motivo (D3)', () => {
      const incoherente = Employee.fromPersistence({
        ...makeEmployee(),
        terminationReason: 'RENUNCIA',
      });

      expect(() => incoherente.withPatch({ phone: '988777666' })).toThrow(
        'Solo un colaborador CESADO puede tener motivo de cese',
      );
    });

    it('no hay detalle sin motivo (D3)', () => {
      const sinMotivo = Employee.fromPersistence({
        ...makeEmployee(),
        status: 'CESADO',
        terminationDate: new Date('2026-12-15T00:00:00.000Z'),
        terminationReasonDetail: 'Texto suelto',
      });

      expect(() => sinMotivo.withPatch({ phone: '988777666' })).toThrow(
        'El detalle del cese requiere un motivo',
      );
    });

    it('un cesado anterior a US-022, sin motivo, sigue siendo válido (D3)', () => {
      const legado = Employee.fromPersistence({
        ...makeEmployee(),
        status: 'CESADO',
        terminationDate: new Date('2026-12-15T00:00:00.000Z'),
      });

      expect(legado.withPatch({ phone: '988777666' }).phone).toBe('988777666');
    });
  });

  describe('markDelete', () => {
    it('anula sin tocar el estado ni la fecha de cese', () => {
      const deleted = makeEmployee().markDelete(NOW);

      expect(deleted.isDeleted()).toBe(true);
      expect(deleted.status).toBe('ACTIVO');
      expect(deleted.terminationDate).toBeNull();
    });
  });

  describe('fullName', () => {
    it('arma el nombre completo con la fórmula de la columna full_name', () => {
      expect(makeEmployee().fullName()).toBe('MARIA ELENA QUISPE ROJAS');
    });
  });
});

describe('asignación vigente (TASK-09)', () => {
  // Con letras a propósito: un id solo de dígitos no cambia con toUpperCase()
  // y el test de minúsculas pasaría aunque la entidad no normalizara.
  const BRANCH = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
  const POSITION = 'b1c2d3e4-f5a6-4b7c-9d8e-1f2a3b4c5d6e';
  const DIVISION = 'c1d2e3f4-a5b6-4c7d-ae9f-2a3b4c5d6e7f';
  const asignado = () =>
    makeEmployee({
      branchId: BRANCH,
      positionId: POSITION,
      divisionId: DIVISION,
    });

  it('el alta conserva los tres ids', () => {
    expect(asignado()).toMatchObject({
      branchId: BRANCH,
      positionId: POSITION,
      divisionId: DIVISION,
    });
  });

  it('sin asignación, los tres quedan en null', () => {
    expect(makeEmployee()).toMatchObject({
      branchId: null,
      positionId: null,
      divisionId: null,
    });
  });

  it('guarda los ids en minúsculas, como los devuelve Postgres', () => {
    expect(BRANCH.toUpperCase()).not.toBe(BRANCH);
    const employee = makeEmployee({ branchId: BRANCH.toUpperCase() });
    expect(employee.branchId).toBe(BRANCH);
    expect(
      asignado().withPatch({ positionId: POSITION.toUpperCase() }).positionId,
    ).toBe(POSITION);
  });

  it('withPatch con null quita solo esa asignación', () => {
    const next = asignado().withPatch({ branchId: null });
    expect(next).toMatchObject({
      branchId: null,
      positionId: POSITION,
      divisionId: DIVISION,
    });
  });

  it('withPatch sin la clave no toca la asignación', () => {
    const next = asignado().withPatch({ phone: '999000111' });
    expect(next).toMatchObject({
      branchId: BRANCH,
      positionId: POSITION,
      divisionId: DIVISION,
    });
  });

  it.each(['branchId', 'positionId', 'divisionId'] as const)(
    'un %s que no es UUID lanza InvalidEmployeeDataError',
    (field) => {
      expect(() => makeEmployee({ [field]: 'abc' })).toThrow(
        InvalidEmployeeDataError,
      );
      expect(() => asignado().withPatch({ [field]: '123' })).toThrow(
        `El campo ${field} debe ser un UUID`,
      );
    },
  );

  it('el cese conserva la asignación', () => {
    const cesado = asignado().terminate(
      {
        date: new Date('2026-12-15T00:00:00.000Z'),
        reason: 'RENUNCIA',
        reasonDetail: null,
      },
      new Date('2026-12-16T00:00:00.000Z'),
    );
    expect(cesado).toMatchObject({
      status: 'CESADO',
      branchId: BRANCH,
      positionId: POSITION,
      divisionId: DIVISION,
    });
  });
});

describe('errores de asignación (TASK-09)', () => {
  const ID_ORG = '44444444-4444-4444-8444-444444444444';

  it.each([
    ['branch', `La sede ${ID_ORG} no existe`],
    ['position', `El puesto ${ID_ORG} no existe`],
    ['division', `La división ${ID_ORG} no existe`],
  ] as const)('AssignmentNotFoundError(%s) responde 422', (kind, message) => {
    const error = new AssignmentNotFoundError(kind, ID_ORG);
    expect(error.message).toBe(message);
    expect(error.statusCode).toBe(422);
    expect(error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['branch', `La sede ${ID_ORG} está inactiva`],
    ['position', `El puesto ${ID_ORG} está inactivo`],
    ['division', `La división ${ID_ORG} está inactiva`],
  ] as const)('AssignmentInactiveError(%s) responde 422', (kind, message) => {
    const error = new AssignmentInactiveError(kind, ID_ORG);
    expect(error.message).toBe(message);
    expect(error.statusCode).toBe(422);
    expect(error.code).toBe('VALIDATION_ERROR');
  });
});

describe('EmployeeNotFoundError', () => {
  it('arma el mensaje en español, sin sufijo en inglés, y responde 404', () => {
    const error = new EmployeeNotFoundError(ID);

    expect(error.message).toBe(`No se encontró un colaborador con el id ${ID}`);
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe('NOT_FOUND');
  });
});
