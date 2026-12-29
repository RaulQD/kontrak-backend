export interface EmployeeName {
  givenName: string;
  familyName: string;
}

/** La tabla es de employees (regla 4): lo cumple employeeNames y lo conecta app.ts. */
export interface IEmployeeNameReader {
  findName(employeeId: string): Promise<EmployeeName | null>;
}
