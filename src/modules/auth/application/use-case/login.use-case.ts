import { RefreshToken } from '../../domain/entities/refresh-token.entity';
import {
  AccountLockedError,
  InvalidCredentialsError,
} from '../../domain/errors/auth.error';
import { IEmployeeNameReader } from '../ports/employee-name-reader.port';
import { IPasswordHasher } from '../ports/password-hasher.port';
import { IRefreshTokenRepository } from '../ports/refresh-token-repository.port';
import { IRefreshTokenGenerator } from '../ports/token-generator.port';
import { ITokenSigner } from '../ports/token-signer.port';
import { IUserRepository } from '../ports/user.repository.port';
import { loadUserProfile } from './load-user-profile.use-case';

export interface LoginInput {
  email: string;
  password: string;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

export interface LoginOutput {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthTokenConfig {
  accessTtlSeconds: number; // 900(15 min)
  refreshTtlSeconds: number; // 604800 (7 días)
}

export class LoginUseCase {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly employeeNames: IEmployeeNameReader,
    private readonly refreshRepo: IRefreshTokenRepository,
    private readonly hasher: IPasswordHasher,
    private readonly signer: ITokenSigner,
    private readonly refreshGen: IRefreshTokenGenerator,
    private readonly config: AuthTokenConfig,
  ) {}

  async execute(input: LoginInput): Promise<LoginOutput> {
    const now = new Date();
    const email = input.email.trim().toLowerCase();
    const user = await this.userRepo.findByEmail(email);
    if (!user) {
      // Mismo costo que una contraseña incorrecta: el tiempo no revela si el email existe.
      await this.hasher.simulateVerify();
      throw new InvalidCredentialsError();
    }

    if (user.isLocked(now)) {
      throw new AccountLockedError(user.lockedUntil ?? now);
    }
    const passwordOk = await this.hasher.verify(
      input.password,
      user.passwordHash,
    );
    if (!passwordOk) {
      user.registerFailedLogin(now);
      await this.userRepo.save(user);
      throw new InvalidCredentialsError();
    }
    user.ensureActive();

    user.registerSuccessfulLogin();
    await this.userRepo.save(user);

    const [permissions, profile] = await Promise.all([
      this.userRepo.findPermissionsByUserId(user.id),
      loadUserProfile(this.userRepo, this.employeeNames, user.id),
    ]);
    const accessToken = this.signer.signAccess(
      { sub: user.id, email: user.email, permissions, ...profile },
      this.config.accessTtlSeconds,
    );
    const refreshPlain = this.refreshGen.generate();
    const refreshToken = RefreshToken.issue({
      userId: user.id,
      tokenHash: this.refreshGen.hash(refreshPlain),
      expiresAt: new Date(now.getTime() + this.config.refreshTtlSeconds * 1000),
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    await this.refreshRepo.save(refreshToken);
    return {
      accessToken,
      refreshToken: refreshPlain,
      expiresIn: this.config.accessTtlSeconds,
    };
  }
}
