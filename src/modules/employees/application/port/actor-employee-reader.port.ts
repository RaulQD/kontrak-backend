/**
 * Lectura de auth (US-022, D6): ¿qué colaborador es el usuario que hace la
 * petición? Lo declara employees, que es quien lo usa, y lo cumple
 * userEmployeeLinks de auth por tipado estructural: se conecta en index.ts.
 */
export interface IActorEmployeeReader {
  /** null si el usuario no está vinculado a un colaborador (el admin del seed). */
  findEmployeeIdOfUser(userId: string): Promise<string | null>;
}
