import { EmployeeView } from '../../application/port/employee.repository.port';
import { buildFullName } from '../../domain/full-name';
import type { AssignmentNames } from '../assignment';
import {
  AssignmentKind,
  DocumentType,
  EmployeeStatus,
  MaritalStatus,
  Sex,
  TerminationReason,
} from '../../domain/types';

/** Una pieza de la asignación vigente, con id y nombre (TASK-09, D5). */
export interface AssignmentOutput {
  id: string;
  name: string;
}

/**
 * Contrato público de la ficha. Lo usan el detalle, cada elemento del
 * listado y, en US-020b, las respuestas de POST y PATCH.
 * Se escribe campo por campo a propósito: una columna nueva en la BD no
 * llega a la API hasta que alguien la agregue aquí.
 */
export interface EmployeeOutput {
  id: string;
  employeeCode: string | null;
  documentType: DocumentType;
  documentNumber: string;
  firstNames: string;
  lastNameFather: string;
  lastNameMother: string;
  fullName: string;
  sex: Sex | null;
  birthDate: string | null; // YYYY-MM-DD
  maritalStatus: MaritalStatus | null;
  nationality: string | null;
  corporateEmail: string;
  personalEmail: string | null;
  phone: string | null;
  address: string | null;
  ubigeoId: string | null;
  hireDate: string; // YYYY-MM-DD
  terminationDate: string | null; // YYYY-MM-DD
  status: EmployeeStatus;
  terminationReason: TerminationReason | null; // US-022, D13
  // Asignación vigente (TASK-09): null si no la tiene.
  branch: AssignmentOutput | null;
  position: AssignmentOutput | null;
  division: AssignmentOutput | null;
  photoUrl: string | null;
  createdAt: string; // ISO con hora
  updatedAt: string; // ISO con hora
  deletedAt: string | null; // ISO con hora
  // Solo existen si el actor tiene colaborador:leer_sensible.
  hasChildrenUnder18?: boolean;
  essaludLifeInsurance?: boolean;
  terminationReasonDetail?: string | null; // US-022, D13
}
// Columnas @db.Date: sin hora, para que el front en Lima no muestre el día anterior.
const toDateOnly = (d: Date): string => d.toISOString().slice(0, 10);
const toDateOnlyOrNull = (d: Date | null): string | null =>
  d === null ? null : toDateOnly(d);

export function toEmployeeOutput(
  view: EmployeeView,
  canReadSensitive: boolean,
  names: AssignmentNames,
): EmployeeOutput {
  const assignment = (
    kind: AssignmentKind,
    id: string | null,
  ): AssignmentOutput | null => {
    if (id === null) return null;
    const name = names[kind].get(id);
    // Con la FK, organization siempre tiene la fila: si falta el nombre, el
    // caso de uso no llamó a loadAssignmentNames.
    if (name === undefined) {
      throw new Error(`La lectura de organization no trajo ${kind} ${id}`);
    }
    return { id, name };
  };

  const output: EmployeeOutput = {
    id: view.id,
    employeeCode: view.employeeCode,
    documentType: view.documentType,
    documentNumber: view.documentNumber,
    firstNames: view.firstNames,
    lastNameFather: view.lastNameFather,
    lastNameMother: view.lastNameMother,
    fullName: buildFullName(view),
    sex: view.sex,
    birthDate: toDateOnlyOrNull(view.birthDate),
    maritalStatus: view.maritalStatus,
    nationality: view.nationality,
    corporateEmail: view.corporateEmail,
    personalEmail: view.personalEmail,
    phone: view.phone,
    address: view.address,
    ubigeoId: view.ubigeoId,
    hireDate: toDateOnly(view.hireDate),
    terminationDate: toDateOnlyOrNull(view.terminationDate),
    status: view.status,
    terminationReason: view.terminationReason,
    branch: assignment('branch', view.branchId),
    position: assignment('position', view.positionId),
    division: assignment('division', view.divisionId),
    photoUrl: view.photoUrl,
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
    deletedAt: view.deletedAt?.toISOString() ?? null,
  };

  if (!canReadSensitive) return output; // las claves no existen

  if (
    view.hasChildrenUnder18 === undefined ||
    view.essaludLifeInsurance === undefined ||
    view.terminationReasonDetail === undefined
  ) {
    throw new Error(
      'La lectura con permiso sensible no trajo los campos sensibles',
    );
  }
  output.hasChildrenUnder18 = view.hasChildrenUnder18;
  output.essaludLifeInsurance = view.essaludLifeInsurance;
  output.terminationReasonDetail = view.terminationReasonDetail;
  return output;
}
