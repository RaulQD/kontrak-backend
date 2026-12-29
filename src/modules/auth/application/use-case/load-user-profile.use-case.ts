import { UserProfile } from '../../domain/types';
import { IEmployeeNameReader } from '../ports/employee-name-reader.port';
import { IUserRepository } from '../ports/user.repository.port';

export const loadUserProfile = async (
  userRepo: IUserRepository,
  employeeNames: IEmployeeNameReader,
  userId: string,
): Promise<UserProfile> => {
  const { roles, employeeId } = await userRepo.findAccountLinks(userId);
  const name =
    employeeId === null ? null : await employeeNames.findName(employeeId);
  return {
    roles,
    givenName: name?.givenName ?? null,
    familyName: name?.familyName ?? null,
  };
};
