/**
 * Datos de DEMOSTRACIÓN para tu base de DESARROLLO: sedes, divisiones con su
 * jefe, puestos y 70 colaboradores asignados, con estados variados.
 *
 * Sirve para probar el front y los listados con un volumen parecido al real.
 * Los nombres, documentos, correos y direcciones son inventados.
 *
 * Antes:  pnpm prisma migrate deploy && pnpm seed   (puestos, ubigeo y la
 *         sede OFICINA-PRINCIPAL y la división ESTACIONAMIENTOS)
 *         pnpm tsx tests/manual/dev-data.ts          (las cuentas a vincular)
 * Uso:    pnpm tsx tests/manual/demo-data.ts
 * `pnpm seed` no corre este archivo: es aparte.
 *
 * Se puede correr las veces que quieras, y no borra nada:
 * - sedes y divisiones: crea o actualiza por código;
 * - puestos: crea los que faltan por nombre; a uno que ya existe solo le pone
 *   la división si no tiene ninguna;
 * - colaboradores: crea o actualiza por código (DEMO-001 … DEMO-070), así que
 *   conservan su id entre corridas;
 * - cuentas: vincula manager@kontrak.local y employee@kontrak.local (las crea
 *   dev-data) a un jefe y a un colaborador de su equipo. Si dev-data no se
 *   corrió antes, avisa y sigue sin vincularlas.
 * Todo va en una transacción: si algo falla, no queda nada a medias.
 *
 * Como dev-data, escribe directo con Prisma: no pasa por los casos de uso y
 * no deja filas de auditoría. No se corre en producción ni en una base *_test.
 */
import type { Prisma } from '../../src/generated/prisma/client';
import { env } from '../../src/platform/config/env';
import { prisma } from '../../src/platform/database/prisma';
import { positionCode } from '../../src/modules/organization/positions/domain/position-code';

const CODE_PREFIX = 'DEMO-';
const EMAIL_DOMAIN = 'demo.kontrak.local';

const databaseName = (url: string): string =>
  decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));

const guard = (): void => {
  if (env.NODE_ENV === 'production') {
    throw new Error('demo-data no se corre en producción.');
  }
  // Los e2e exigen que la base *_test no tenga filas ajenas a sus fixtures.
  if (databaseName(env.DATABASE_URL).endsWith('_test')) {
    throw new Error(
      'DATABASE_URL apunta a una base *_test: demo-data es para la de desarrollo.',
    );
  }
};

// ─── Sedes ──────────────────────────────────────────────────────────────────
// OFICINA-PRINCIPAL la crea el seed. PLAYA-BRENA queda inactiva (cerrada): no
// se le puede asignar a nadie, pero un cesado la conserva en su ficha.

type BranchSeed = {
  code: string;
  name: string;
  address: string;
  ubigeoId: string;
  sunatEstablishmentCode: string;
  isActive?: boolean;
};

const BRANCHES: BranchSeed[] = [
  {
    code: 'PLAYA-MIRAFLORES',
    name: 'Playa Miraflores',
    address: 'Av. José Larco cdra. 10',
    ubigeoId: '150122',
    sunatEstablishmentCode: '0001',
  },
  {
    code: 'PLAYA-SURCO',
    name: 'Playa Santiago de Surco',
    address: 'Av. Primavera cdra. 25',
    ubigeoId: '150140',
    sunatEstablishmentCode: '0002',
  },
  {
    code: 'PLAYA-SAN-ISIDRO',
    name: 'Playa San Isidro',
    address: 'Av. Camino Real cdra. 4',
    ubigeoId: '150131',
    sunatEstablishmentCode: '0003',
  },
  {
    code: 'PLAYA-SAN-MIGUEL',
    name: 'Playa San Miguel',
    address: 'Av. La Marina cdra. 22',
    ubigeoId: '150136',
    sunatEstablishmentCode: '0004',
  },
  {
    code: 'PLAYA-JESUS-MARIA',
    name: 'Playa Jesús María',
    address: 'Av. Salaverry cdra. 24',
    ubigeoId: '150113',
    sunatEstablishmentCode: '0005',
  },
  {
    code: 'PLAYA-LA-MOLINA',
    name: 'Playa La Molina',
    address: 'Av. Javier Prado Este cdra. 46',
    ubigeoId: '150114',
    sunatEstablishmentCode: '0006',
  },
  {
    code: 'PLAYA-CALLAO',
    name: 'Playa Callao',
    address: 'Av. Elmer Faucett cdra. 30',
    ubigeoId: '070101',
    sunatEstablishmentCode: '0007',
  },
  {
    code: 'PLAYA-AREQUIPA',
    name: 'Playa Arequipa',
    address: 'Av. Ejército cdra. 7',
    ubigeoId: '040103',
    sunatEstablishmentCode: '0008',
  },
  {
    code: 'PLAYA-TRUJILLO',
    name: 'Playa Trujillo',
    address: 'Av. América Oeste cdra. 6',
    ubigeoId: '130101',
    sunatEstablishmentCode: '0009',
  },
  {
    code: 'PLAYA-BRENA',
    name: 'Playa Breña (cerrada)',
    address: 'Av. Arica cdra. 8',
    ubigeoId: '150105',
    sunatEstablishmentCode: '0010',
    isActive: false,
  },
];

// ─── Divisiones ─────────────────────────────────────────────────────────────
// ESTACIONAMIENTOS la crea el seed: aquí solo se le asigna el jefe. EVENTOS
// queda inactiva y sin jefe. `manager` es el código del colaborador jefe.

type DivisionSeed = {
  code: string;
  name: string;
  manager: string | null;
  isActive?: boolean;
};

const DIVISIONS: DivisionSeed[] = [
  { code: 'ESTACIONAMIENTOS', name: 'Estacionamientos', manager: 'DEMO-001' },
  { code: 'VALET-PARKING', name: 'Valet parking', manager: 'DEMO-025' },
  { code: 'MONITOREO-CCTV', name: 'Monitoreo y CCTV', manager: 'DEMO-017' },
  {
    code: 'MANTENIMIENTO',
    name: 'Mantenimiento y soporte técnico',
    manager: 'DEMO-020',
  },
  { code: 'COMERCIAL', name: 'Comercial y desarrollo', manager: 'DEMO-004' },
  {
    code: 'ADMINISTRACION',
    name: 'Administración y finanzas',
    manager: 'DEMO-007',
  },
  { code: 'GESTION-HUMANA', name: 'Gestión humana', manager: 'DEMO-011' },
  { code: 'TECNOLOGIA', name: 'Soluciones tecnológicas', manager: 'DEMO-014' },
  {
    code: 'SSOMA',
    name: 'Seguridad y salud en el trabajo',
    manager: 'DEMO-016',
  },
  {
    code: 'EVENTOS',
    name: 'Eventos y campañas',
    manager: null,
    isActive: false,
  },
];

// ─── Puestos ────────────────────────────────────────────────────────────────
// La mayoría ya los crea el seed (vienen del Excel del negocio). Los cuatro
// marcados como nuevos no estaban en el catálogo.

type PositionSeed = { name: string; division: string; isNew?: boolean };

const POSITIONS: PositionSeed[] = [
  { name: 'GERENTE DE UNIDAD ESTACIONAMIENTOS', division: 'ESTACIONAMIENTOS' },
  { name: 'JEFE DE NEGOCIO', division: 'ESTACIONAMIENTOS' },
  { name: 'ADMINISTRADOR DE NEGOCIO', division: 'ESTACIONAMIENTOS' },
  { name: 'ADMINISTRADOR JUNIOR', division: 'ESTACIONAMIENTOS' },
  { name: 'SUPERVISOR OPERATIVO', division: 'ESTACIONAMIENTOS' },
  { name: 'ANFITRION(A)', division: 'ESTACIONAMIENTOS' },
  { name: 'OPERARIO DE LIMPIEZA', division: 'ESTACIONAMIENTOS' },
  { name: 'SUPERVISOR VALET PARKING', division: 'VALET-PARKING' },
  { name: 'VALET', division: 'VALET-PARKING' },
  { name: 'COORDINADOR DE CALIDAD Y CCTV', division: 'MONITOREO-CCTV' },
  { name: 'OPERADOR CCTV', division: 'MONITOREO-CCTV' },
  { name: 'COORDINADOR DE MANTENIMIENTO', division: 'MANTENIMIENTO' },
  { name: 'TECNICO DE MANTENIMIENTO', division: 'MANTENIMIENTO' },
  { name: 'TECNICO DE SOPORTE EN PLAYAS', division: 'MANTENIMIENTO' },
  { name: 'TECNICO ELECTRONICO', division: 'MANTENIMIENTO' },
  { name: 'GERENTE COMERCIAL Y DESARROLLO', division: 'COMERCIAL' },
  { name: 'GESTOR COMERCIAL', division: 'COMERCIAL' },
  { name: 'ANALISTA DE ATENCION AL CLIENTE', division: 'COMERCIAL' },
  { name: 'JEFE DE SERVICIOS ADMINISTRATIVOS', division: 'ADMINISTRACION' },
  { name: 'CONTADOR GENERAL', division: 'ADMINISTRACION', isNew: true },
  { name: 'ANALISTA CONTABLE', division: 'ADMINISTRACION', isNew: true },
  { name: 'GESTOR DE COBRANZAS', division: 'ADMINISTRACION' },
  { name: 'JEFE DE GESTION HUMANA', division: 'GESTION-HUMANA', isNew: true },
  {
    name: 'ANALISTA DE GESTION HUMANA',
    division: 'GESTION-HUMANA',
    isNew: true,
  },
  { name: 'ASISTENTA SOCIAL', division: 'GESTION-HUMANA' },
  { name: 'JEFE DE SOLUCIONES TECNOLOGICAS', division: 'TECNOLOGIA' },
  { name: 'ASISTENTE DE TECNOLOGIA', division: 'TECNOLOGIA' },
  { name: 'SUPERVISOR SSOMA', division: 'SSOMA' },
];

// ─── Cuentas vinculadas ─────────────────────────────────────────────────────
// Para probar «mi ficha» y el alcance del jefe (US-008b): el MANAGER es el jefe
// de Valet parking, y el EMPLOYEE, un valet de su división. Solo se cambia
// users.employee_id: la contraseña, los roles y si la cuenta está activa
// siguen siendo cosa de dev-data. Si cesas a uno de ellos por la API, su
// cuenta se desactiva; dev-data la vuelve a activar.

const LINKED_USERS = [
  { email: 'hr-admin@kontrak.local', employee: 'DEMO-011' }, // Lucía Herrera, jefa de Gestión Humana
  { email: 'hr-analyst@kontrak.local', employee: 'DEMO-012' }, // Karen Sánchez, analista de Gestión Humana
  { email: 'manager@kontrak.local', employee: 'DEMO-025' },
  { email: 'employee@kontrak.local', employee: 'DEMO-026' },
] as const;

// ─── Colaboradores ──────────────────────────────────────────────────────────
// Una fila por colaborador: código | nombres | ap. paterno | ap. materno |
// sexo | ingreso | sede | puesto. La división es la del puesto.
// Los estados distintos de ACTIVO y los documentos que no son DNI van aparte,
// en STATUS y DOCUMENTS. Sin «QUISPE» ni «9905»: la carpeta 2 de Postman los
// busca y espera un solo resultado (el de dev-data).

const ROWS = `
001 | CARMEN ROSA     | VARGAS     | LEON       | F | 2016-03-01 | OFICINA-PRINCIPAL | GERENTE DE UNIDAD ESTACIONAMIENTOS
002 | JORGE LUIS      | SALAZAR    | MEDINA     | M | 2017-06-12 | OFICINA-PRINCIPAL | JEFE DE NEGOCIO
003 | PATRICIA        | CASTRO     | NUÑEZ      | F | 2018-01-15 | OFICINA-PRINCIPAL | JEFE DE NEGOCIO
004 | RICARDO         | PAREDES    | SOTO       | M | 2016-09-05 | OFICINA-PRINCIPAL | GERENTE COMERCIAL Y DESARROLLO
005 | VANESSA         | FLORES     | CARDENAS   | F | 2021-04-19 | OFICINA-PRINCIPAL | GESTOR COMERCIAL
006 | DIEGO ALONSO    | REYES      | GUTIERREZ  | M | 2023-02-06 | OFICINA-PRINCIPAL | ANALISTA DE ATENCION AL CLIENTE
007 | MONICA          | ESPINOZA   | VEGA       | F | 2017-03-20 | OFICINA-PRINCIPAL | JEFE DE SERVICIOS ADMINISTRATIVOS
008 | FERNANDO        | ROJAS      | ALVARADO   | M | 2019-07-01 | OFICINA-PRINCIPAL | CONTADOR GENERAL
009 | GABRIELA        | MORALES    | PEÑA       | F | 2022-10-03 | OFICINA-PRINCIPAL | ANALISTA CONTABLE
010 | OSCAR           | DELGADO    | RIOS       | M | 2018-08-01 | OFICINA-PRINCIPAL | GESTOR DE COBRANZAS
011 | LUCIA           | HERRERA    | CAMPOS     | F | 2018-05-14 | OFICINA-PRINCIPAL | JEFE DE GESTION HUMANA
012 | KAREN           | SANCHEZ    | MAMANI     | F | 2022-03-07 | OFICINA-PRINCIPAL | ANALISTA DE GESTION HUMANA
013 | ELIZABETH       | TORRES     | HUAMANI    | F | 2020-11-02 | OFICINA-PRINCIPAL | ASISTENTA SOCIAL
014 | ANDRES          | NAVARRO    | SILVA      | M | 2019-02-18 | OFICINA-PRINCIPAL | JEFE DE SOLUCIONES TECNOLOGICAS
015 | KEVIN           | CHAVEZ     | CONDORI    | M | 2024-06-03 | OFICINA-PRINCIPAL | ASISTENTE DE TECNOLOGIA
016 | MIGUEL ANGEL    | RAMIREZ    | ORTIZ      | M | 2020-01-13 | OFICINA-PRINCIPAL | SUPERVISOR SSOMA
017 | SANDRA          | VILLANUEVA | PALACIOS   | F | 2019-09-09 | OFICINA-PRINCIPAL | COORDINADOR DE CALIDAD Y CCTV
018 | CHRISTIAN       | GOMEZ      | TICONA     | M | 2021-08-16 | OFICINA-PRINCIPAL | OPERADOR CCTV
019 | JHONATAN        | APAZA      | CHOQUE     | M | 2023-05-22 | OFICINA-PRINCIPAL | OPERADOR CCTV
020 | VICTOR HUGO     | CABRERA    | LUNA       | M | 2017-11-27 | OFICINA-PRINCIPAL | COORDINADOR DE MANTENIMIENTO
021 | ALEJANDRA       | MENDEZ     | ZAPATA     | F | 2019-04-01 | PLAYA-MIRAFLORES  | ADMINISTRADOR DE NEGOCIO
022 | RAUL            | INFANTE    | QUIROZ     | M | 2021-01-11 | PLAYA-MIRAFLORES  | SUPERVISOR OPERATIVO
023 | MILAGROS        | CCAHUANA   | HUARACA    | F | 2024-09-02 | PLAYA-MIRAFLORES  | ANFITRION(A)
024 | JOSE CARLOS     | YUPANQUI   | ROMERO     | M | 2025-03-17 | PLAYA-MIRAFLORES  | ANFITRION(A)
025 | ERICK           | BENAVIDES  | LOZANO     | M | 2018-10-08 | PLAYA-MIRAFLORES  | SUPERVISOR VALET PARKING
026 | BRYAN           | PUMA       | ARIAS      | M | 2023-07-10 | PLAYA-MIRAFLORES  | VALET
027 | LUIS ENRIQUE    | MARQUEZ    | BRICEÑO    | M | 2024-01-08 | PLAYA-MIRAFLORES  | VALET
028 | JUANA           | HUAMAN     | CUSI       | F | 2022-06-20 | PLAYA-MIRAFLORES  | OPERARIO DE LIMPIEZA
029 | CESAR AUGUSTO   | LOPEZ      | AGUILAR    | M | 2018-02-05 | PLAYA-SURCO       | ADMINISTRADOR DE NEGOCIO
030 | DANIELA         | SUAREZ     | PINTO      | F | 2021-10-18 | PLAYA-SURCO       | SUPERVISOR OPERATIVO
031 | STEFANY         | MAYTA      | GARCIA     | F | 2025-01-06 | PLAYA-SURCO       | ANFITRION(A)
032 | ALEXANDER       | CRUZ       | VALDIVIA   | M | 2024-04-15 | PLAYA-SURCO       | ANFITRION(A)
033 | ROCIO           | ALVAREZ    | TAPIA      | F | 2024-02-12 | PLAYA-SURCO       | ANFITRION(A)
034 | RENZO           | FARFAN     | OSORIO     | M | 2023-11-06 | PLAYA-SURCO       | VALET
035 | HECTOR          | CASTILLO   | POMA       | M | 2020-08-24 | PLAYA-SURCO       | TECNICO DE SOPORTE EN PLAYAS
036 | ROXANA          | GUERRERO   | SALINAS    | F | 2019-06-03 | PLAYA-SAN-ISIDRO  | ADMINISTRADOR DE NEGOCIO
037 | MARCO ANTONIO   | ZEGARRA    | LLANOS     | M | 2022-12-05 | PLAYA-SAN-ISIDRO  | ANFITRION(A)
038 | YESENIA         | CUSIHUAMAN | MAMANI     | F | 2025-05-12 | PLAYA-SAN-ISIDRO  | ANFITRION(A)
039 | ANDREA          | MONTOYA    | RESTREPO   | F | 2025-08-04 | PLAYA-SAN-ISIDRO  | ANFITRION(A)
040 | FRANCO          | IBAÑEZ     | ROSALES    | M | 2026-06-01 | PLAYA-SAN-ISIDRO  | VALET
041 | TERESA          | CONDORI    | APAZA      | F | 2021-03-15 | PLAYA-SAN-ISIDRO  | OPERARIO DE LIMPIEZA
042 | PAOLO           | ACOSTA     | VILCHEZ    | M | 2023-09-11 | PLAYA-SAN-MIGUEL  | ADMINISTRADOR JUNIOR
043 | WILMER          | HUAMANI    | CHUCTAYA   | M | 2020-05-04 | PLAYA-SAN-MIGUEL  | SUPERVISOR OPERATIVO
044 | KATHERINE       | LEON       | MALDONADO  | F | 2024-10-21 | PLAYA-SAN-MIGUEL  | ANFITRION(A)
045 | ANTHONY         | SOLIS      | CARRASCO   | M | 2025-02-03 | PLAYA-SAN-MIGUEL  | ANFITRION(A)
046 | NATALY          | ROMERO     | ESCOBAR    | F | 2023-03-27 | PLAYA-SAN-MIGUEL  | ANFITRION(A)
047 | JULIO CESAR     | TICONA     | MAMANI     | M | 2019-12-02 | PLAYA-SAN-MIGUEL  | TECNICO DE MANTENIMIENTO
048 | SILVIA          | ORTEGA     | MANRIQUE   | F | 2018-07-16 | PLAYA-JESUS-MARIA | ADMINISTRADOR DE NEGOCIO
049 | MARIBEL         | CHOQUE     | LAURA      | F | 2022-01-24 | PLAYA-JESUS-MARIA | ANFITRION(A)
050 | JEAN PIERRE     | VASQUEZ    | ALIAGA     | M | 2024-07-08 | PLAYA-JESUS-MARIA | ANFITRION(A)
051 | CLAUDIA         | PACHECO    | BERNAL     | F | 2025-09-15 | PLAYA-JESUS-MARIA | ANFITRION(A)
052 | EDGAR           | HUARACA    | PALOMINO   | M | 2020-02-10 | PLAYA-JESUS-MARIA | OPERARIO DE LIMPIEZA
053 | GIANCARLO       | FERNANDEZ  | URIBE      | M | 2022-08-01 | PLAYA-LA-MOLINA   | ADMINISTRADOR JUNIOR
054 | FIORELLA        | VALVERDE   | CORDOVA    | F | 2024-11-04 | PLAYA-LA-MOLINA   | ANFITRION(A)
055 | ADRIAN          | PEREYRA    | SALAS      | M | 2025-04-21 | PLAYA-LA-MOLINA   | ANFITRION(A)
056 | JHON            | MARIN      | OCHOA      | M | 2023-06-05 | PLAYA-LA-MOLINA   | VALET
057 | RONALD          | CHUQUIMIA  | YAURI      | M | 2021-05-17 | PLAYA-LA-MOLINA   | TECNICO ELECTRONICO
058 | GLADYS          | VIDAL      | OBANDO     | F | 2017-08-14 | PLAYA-CALLAO      | ADMINISTRADOR DE NEGOCIO
059 | SEGUNDO         | TELLO      | CHAPOÑAN   | M | 2020-10-12 | PLAYA-CALLAO      | SUPERVISOR OPERATIVO
060 | ESTEFANIA       | RIVERA     | MEZA       | F | 2023-12-11 | PLAYA-CALLAO      | ANFITRION(A)
061 | JUNIOR          | CUEVA      | NIETO      | M | 2025-06-02 | PLAYA-CALLAO      | ANFITRION(A)
062 | ANGIE           | POLO       | SANDOVAL   | F | 2026-01-05 | PLAYA-CALLAO      | ANFITRION(A)
063 | ROBERTO         | ZUÑIGA     | CARPIO     | M | 2018-04-09 | PLAYA-AREQUIPA    | ADMINISTRADOR DE NEGOCIO
064 | YULIANA         | CCAPA      | HUANCA     | F | 2024-03-04 | PLAYA-AREQUIPA    | ANFITRION(A)
065 | ELVIS           | MAMANI     | TURPO      | M | 2025-07-14 | PLAYA-AREQUIPA    | ANFITRION(A)
066 | WALTER          | QUIPE      | LAZO       | M | 2021-11-22 | PLAYA-AREQUIPA    | TECNICO DE MANTENIMIENTO
067 | LIZBETH         | RODRIGUEZ  | AVILA      | F | 2023-01-16 | PLAYA-TRUJILLO    | ADMINISTRADOR JUNIOR
068 | JOEL            | ALFARO     | GAMBOA     | M | 2024-08-19 | PLAYA-TRUJILLO    | ANFITRION(A)
069 | MARILYN         | SEGURA     | CHACON     | F | 2025-10-06 | PLAYA-TRUJILLO    | ANFITRION(A)
070 | NELSON          | HUAYTA     | RAMOS      | M | 2021-05-03 | PLAYA-BRENA       | ANFITRION(A)
`;

type StatusSeed = Pick<
  Prisma.EmployeeUncheckedCreateInput,
  'status' | 'terminationReason' | 'terminationReasonDetail'
> & { terminationDate?: string };

// Los cesados conservan su sede, puesto y división, como en la API.
const STATUS: Record<string, StatusSeed> = {
  '010': {
    status: 'CESADO',
    terminationDate: '2026-07-31',
    terminationReason: 'MUTUO_DISENSO',
  },
  '012': { status: 'VACACIONES' },
  '019': { status: 'VACACIONES' },
  '024': { status: 'VACACIONES' },
  '033': {
    status: 'CESADO',
    terminationDate: '2026-11-15',
    terminationReason: 'RENUNCIA',
    terminationReasonDetail: 'Presentó su carta de renuncia',
  },
  '040': {
    status: 'CESADO',
    terminationDate: '2026-08-20',
    terminationReason: 'NO_SUPERO_PERIODO_PRUEBA',
  },
  '049': { status: 'SUBSIDIADO' },
  '056': { status: 'SUSPENDIDO' },
  '062': {
    status: 'CESADO',
    terminationDate: '2026-10-31',
    terminationReason: 'TERMINO_CONTRATO_MODAL',
  },
  '070': {
    status: 'CESADO',
    terminationDate: '2026-09-30',
    terminationReason: 'OTRO',
    terminationReasonDetail: 'Cierre de la playa Breña',
  },
};

// Por defecto, DNI 982000NN y nacionalidad PERUANA.
const DOCUMENTS: Record<
  string,
  { documentType: 'CE' | 'PTP'; documentNumber: string; nationality: string }
> = {
  '027': {
    documentType: 'CE',
    documentNumber: '001982027',
    nationality: 'VENEZOLANA',
  },
  '039': {
    documentType: 'PTP',
    documentNumber: '100982039',
    nationality: 'COLOMBIANA',
  },
  '056': {
    documentType: 'CE',
    documentNumber: '001982056',
    nationality: 'VENEZOLANA',
  },
};

// Distritos de residencia (INEI), según la ciudad de la sede.
const HOME_UBIGEOS = {
  LIMA: [
    '150132',
    '150110',
    '150117',
    '150103',
    '150142',
    '150141',
    '150116',
    '150121',
    '150108',
    '150130',
    '150104',
    '150128',
    '150112',
    '150115',
    '150120',
    '150133',
  ],
  CALLAO: ['070101', '070102', '070106', '070104'],
  AREQUIPA: ['040101', '040103', '040104', '040129'],
  TRUJILLO: ['130101', '130105'],
} as const;

const CITY_BY_BRANCH: Record<string, keyof typeof HOME_UBIGEOS> = {
  'PLAYA-CALLAO': 'CALLAO',
  'PLAYA-AREQUIPA': 'AREQUIPA',
  'PLAYA-TRUJILLO': 'TRUJILLO',
};

const STREETS = [
  'Jr. Los Jazmines',
  'Av. Los Próceres',
  'Calle Las Gardenias',
  'Jr. San Martín',
  'Av. Las Palmeras',
  'Calle Los Cedros',
  'Jr. Bolognesi',
  'Av. Túpac Amaru',
] as const;

const MARITAL = [
  'SOLTERO',
  'CASADO',
  'CONVIVIENTE',
  'SOLTERO',
  'CASADO',
  'DIVORCIADO',
  'SOLTERO',
  'VIUDO',
] as const;

type Row = {
  n: number;
  key: string;
  firstNames: string;
  lastNameFather: string;
  lastNameMother: string;
  sex: 'MASCULINO' | 'FEMENINO';
  hireDate: string;
  branch: string;
  position: string;
};

const parseRows = (): Row[] =>
  ROWS.trim()
    .split('\n')
    .map((line, index) => {
      const cells = line.split('|').map((cell) => cell.trim());
      if (cells.length !== 8) {
        throw new Error(
          `Fila ${index + 1} con ${cells.length} columnas: ${line}`,
        );
      }
      const [key, firstNames, father, mother, sex, hireDate, branch, position] =
        cells as [
          string,
          string,
          string,
          string,
          string,
          string,
          string,
          string,
        ];
      if (sex !== 'F' && sex !== 'M') {
        throw new Error(`Fila ${key}: sexo «${sex}» (usa F o M)`);
      }
      return {
        n: Number(key),
        key,
        firstNames,
        lastNameFather: father,
        lastNameMother: mother,
        sex: sex === 'F' ? 'FEMENINO' : 'MASCULINO',
        hireDate,
        branch,
        position,
      };
    });

const ascii = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

const pick = <T>(list: readonly T[], n: number): T =>
  list[n % list.length] as T;

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

// Correo corporativo: nombre.apellido; si se repite, se agrega el materno.
const corporateEmails = (rows: Row[]): Map<string, string> => {
  const used = new Set<string>();
  const emails = new Map<string, string>();
  for (const row of rows) {
    const first = ascii(row.firstNames.split(' ')[0] ?? row.firstNames);
    let local = `${first}.${ascii(row.lastNameFather)}`;
    if (used.has(local)) local += `.${ascii(row.lastNameMother)}`;
    used.add(local);
    emails.set(row.key, `${local}@${EMAIL_DOMAIN}`);
  }
  return emails;
};

const employeeData = (
  row: Row,
  email: string,
  ids: { branchId: string; positionId: string; divisionId: string },
): Omit<Prisma.EmployeeUncheckedCreateInput, 'id'> => {
  const { n } = row;
  const status = STATUS[row.key];
  const document = DOCUMENTS[row.key];
  const hireYear = Number(row.hireDate.slice(0, 4));
  // Entre 1968 y 2003, y con al menos 19 años al ingresar.
  const birthYear = Math.min(1968 + ((n * 7) % 36), hireYear - 19);
  const birthDate = `${birthYear}-${String(((n * 5) % 12) + 1).padStart(2, '0')}-${String(((n * 11) % 28) + 1).padStart(2, '0')}`;
  const city = CITY_BY_BRANCH[row.branch] ?? 'LIMA';
  return {
    employeeCode: `${CODE_PREFIX}${row.key}`,
    documentType: document?.documentType ?? 'DNI',
    documentNumber: document?.documentNumber ?? String(98200000 + n),
    nationality: document?.nationality ?? 'PERUANA',
    firstNames: row.firstNames,
    lastNameFather: row.lastNameFather,
    lastNameMother: row.lastNameMother,
    sex: row.sex,
    birthDate: day(birthDate),
    maritalStatus: pick(MARITAL, n),
    corporateEmail: email,
    personalEmail:
      n % 2 === 0
        ? `${ascii(row.firstNames.split(' ')[0] ?? '')}.${ascii(row.lastNameMother)}${n}@example.com`
        : null,
    phone: `9${10000000 + ((n * 1299709) % 89999999)}`,
    address: `${pick(STREETS, n)} ${100 + ((n * 37) % 900)}`,
    ubigeoId: pick(HOME_UBIGEOS[city], n),
    hireDate: day(row.hireDate),
    status: status?.status ?? 'ACTIVO',
    terminationDate: status?.terminationDate
      ? day(status.terminationDate)
      : null,
    terminationReason: status?.terminationReason ?? null,
    terminationReasonDetail: status?.terminationReasonDetail ?? null,
    hasChildrenUnder18: n % 3 === 0,
    essaludLifeInsurance: n % 4 === 0,
    deletedAt: null,
    ...ids,
  };
};

const main = async (): Promise<void> => {
  guard();
  const rows = parseRows();
  const warnings: string[] = [];
  const emails = corporateEmails(rows);

  await prisma.$transaction(
    async (tx) => {
      // Sedes
      const branchIds = new Map<string, string>();
      const office = await tx.branch.findUnique({
        where: { code: 'OFICINA-PRINCIPAL' },
      });
      if (!office) {
        throw new Error(
          'Falta la sede OFICINA-PRINCIPAL: corre antes pnpm seed.',
        );
      }
      branchIds.set(office.code, office.id);
      for (const { isActive = true, ...branch } of BRANCHES) {
        const data = {
          ...branch,
          kind: 'PLAYA' as const,
          isActive,
          deletedAt: null,
        };
        const saved = await tx.branch.upsert({
          where: { code: branch.code },
          update: data,
          create: data,
        });
        branchIds.set(saved.code, saved.id);
      }

      // Divisiones (el jefe se asigna al final, cuando existen los colaboradores)
      const divisionIds = new Map<string, string>();
      for (const { code, name, isActive = true } of DIVISIONS) {
        const saved = await tx.division.upsert({
          where: { code },
          update:
            code === 'ESTACIONAMIENTOS'
              ? {}
              : { name, isActive, deletedAt: null },
          create: { code, name, isActive },
        });
        divisionIds.set(code, saved.id);
      }

      // Puestos
      const positionIds = new Map<string, string>();
      const positionDivision = new Map<string, string>();
      for (const { name, division } of POSITIONS) {
        const divisionId = divisionIds.get(division);
        if (!divisionId)
          throw new Error(
            `El puesto ${name} usa la división ${division}, que no está en DIVISIONS`,
          );
        const existing = await tx.position.findUnique({ where: { name } });
        if (existing?.deletedAt) {
          throw new Error(
            `El puesto ${name} está anulado: restáuralo o cambia el nombre.`,
          );
        }
        const saved = existing
          ? existing.divisionId === null
            ? await tx.position.update({
                where: { id: existing.id },
                data: { divisionId },
              })
            : existing
          : await tx.position.create({
              data: { code: positionCode(name), name, divisionId },
            });
        if (saved.divisionId !== divisionId) {
          console.warn(
            `⚠️  ${name} ya pertenece a otra división: se deja como está.`,
          );
        }
        positionIds.set(name, saved.id);
        positionDivision.set(name, division);
      }

      // Colaboradores
      const employeeIds = new Map<string, string>();
      for (const row of rows) {
        const branchId = branchIds.get(row.branch);
        const positionId = positionIds.get(row.position);
        const division = positionDivision.get(row.position);
        const divisionId = division ? divisionIds.get(division) : undefined;
        if (!branchId)
          throw new Error(`Fila ${row.key}: la sede ${row.branch} no existe`);
        if (!positionId || !divisionId)
          throw new Error(
            `Fila ${row.key}: el puesto ${row.position} no está en POSITIONS`,
          );
        const code = `${CODE_PREFIX}${row.key}`;
        const data = employeeData(row, emails.get(row.key) ?? '', {
          branchId,
          positionId,
          divisionId,
        });
        const existing = await tx.employee.findFirst({
          where: { employeeCode: code, deletedAt: null },
          select: { id: true },
        });
        const saved = existing
          ? await tx.employee.update({ where: { id: existing.id }, data })
          : await tx.employee.create({ data });
        employeeIds.set(code, saved.id);
      }

      // Jefes de división
      for (const { code, manager } of DIVISIONS) {
        const managerEmployeeId = manager
          ? (employeeIds.get(manager) ?? null)
          : null;
        if (manager && !managerEmployeeId)
          throw new Error(`El jefe ${manager} de ${code} no está en ROWS`);
        await tx.division.update({
          where: { code },
          data: { managerEmployeeId },
        });
      }

      // Cuentas vinculadas
      for (const { email, employee } of LINKED_USERS) {
        const employeeId = employeeIds.get(employee);
        if (!employeeId) throw new Error(`${employee} no está en ROWS`);
        const user = await tx.user.findFirst({
          where: { email, deletedAt: null },
          select: { id: true },
        });
        if (!user) {
          warnings.push(
            `No existe ${email}: corre dev-data y vuelve a correr demo-data para vincularla.`,
          );
          continue;
        }
        // Una sola cuenta viva por colaborador (ux_users_employee_id_active).
        const other = await tx.user.findFirst({
          where: { employeeId, deletedAt: null, id: { not: user.id } },
          select: { email: true },
        });
        if (other) {
          warnings.push(
            `${employee} ya está vinculado a ${other.email}: ${email} no se vinculó.`,
          );
          continue;
        }
        await tx.user.update({ where: { id: user.id }, data: { employeeId } });
      }
    },
    { timeout: 60_000 },
  );

  // Resumen
  const byStatus = await prisma.employee.groupBy({
    by: ['status'],
    where: { employeeCode: { startsWith: CODE_PREFIX }, deletedAt: null },
    _count: true,
  });
  const byBranch = await prisma.branch.findMany({
    where: {
      code: { in: ['OFICINA-PRINCIPAL', ...BRANCHES.map((b) => b.code)] },
    },
    select: {
      code: true,
      isActive: true,
      _count: {
        select: {
          employees: { where: { employeeCode: { startsWith: CODE_PREFIX } } },
        },
      },
    },
    orderBy: { code: 'asc' },
  });
  const byDivision = await prisma.division.findMany({
    where: { code: { in: DIVISIONS.map((d) => d.code) } },
    select: {
      code: true,
      isActive: true,
      manager: { select: { fullName: true } },
      _count: {
        select: {
          employees: { where: { employeeCode: { startsWith: CODE_PREFIX } } },
        },
      },
    },
    orderBy: { code: 'asc' },
  });

  console.info(
    `\n${rows.length} colaboradores DEMO-001 … DEMO-${String(rows.length).padStart(3, '0')}`,
  );
  for (const s of byStatus)
    console.info(`  ${s.status.padEnd(11)} ${s._count}`);
  console.info('\nSedes:');
  for (const b of byBranch) {
    console.info(
      `  ${b.code.padEnd(18)} ${String(b._count.employees).padStart(2)}${b.isActive ? '' : '  (inactiva)'}`,
    );
  }
  console.info('\nDivisiones:');
  for (const d of byDivision) {
    const manager = d.manager?.fullName ?? 'sin jefe';
    console.info(
      `  ${d.code.padEnd(17)} ${String(d._count.employees).padStart(2)}  jefe: ${manager}${d.isActive ? '' : '  (inactiva)'}`,
    );
  }
  console.info(
    `\nPuestos: ${POSITIONS.length} con división (${POSITIONS.filter((p) => p.isNew).length} nuevos).`,
  );
  const linked = await prisma.user.findMany({
    where: {
      email: { in: LINKED_USERS.map((u) => u.email) },
      deletedAt: null,
      employee: { employeeCode: { startsWith: CODE_PREFIX } },
    },
    select: {
      email: true,
      employee: {
        select: {
          employeeCode: true,
          fullName: true,
          position: { select: { name: true } },
        },
      },
    },
    orderBy: { email: 'asc' },
  });
  console.info(`\nCuentas vinculadas:${linked.length ? '' : ' ninguna'}`);
  for (const u of linked) {
    console.info(
      `  ${u.email.padEnd(24)} → ${u.employee?.employeeCode} ${u.employee?.fullName} (${u.employee?.position?.name})`,
    );
  }
  for (const warning of warnings) console.warn(`⚠️  ${warning}`);
};

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
