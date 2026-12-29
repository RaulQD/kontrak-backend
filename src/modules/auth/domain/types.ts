export type UserProfile = {
  roles: string[]; // códigos: HR_ADMIN, HR_ANALYST…
  givenName: string | null; // nombres del colaborador; null si la cuenta no tiene colaborador
  familyName: string | null; // apellido paterno
};

export type AccessPayload = UserProfile & {
  sub: string;
  email: string;
  permissions: string[];
};

export type VerifiedAccessPayload = AccessPayload & {
  iat: number;
  exp: number;
};

export type UserAccessStatus = {
  isActive: boolean;
  tokensRevokedAt: Date | null;
};

export type AuthenticatedUser = {
  id: string;
  email: string;
  roles: string[];
  permissions: string[];
};
export type AccountLinks = {
  roles: string[];
  employeeId: string | null;
};
