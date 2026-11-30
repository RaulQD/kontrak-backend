import { Prisma } from '../../../../../generated/prisma/client';

/** Índices únicos de organization que se traducen a 409. */
const UNIQUE_INDEXES = ['branches_code_key'] as const;
export type OrganizationUniqueIndex = (typeof UNIQUE_INDEXES)[number];

type DriverAdapterMeta = {
  driverAdapterError?: { cause?: { originalMessage?: string } };
};

/**
 * Qué índice único se violó, o null si no es un P2002 de estos índices.
 * Con el adaptador pg, Prisma no llena `meta.target`: se lee el nombre del
 * índice en el mensaje de Postgres, entre comillas ("…") o entre « » según
 * `lc_messages`. Es la misma técnica que employees/prisma-error.ts.
 */
export const violatedUniqueIndex = (
  error: unknown,
): OrganizationUniqueIndex | null => {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return null;
  }
  const meta = error.meta as DriverAdapterMeta | undefined;
  const message = meta?.driverAdapterError?.cause?.originalMessage ?? '';
  return (
    UNIQUE_INDEXES.find((name) =>
      new RegExp(`["«]${name}["»]`).test(message),
    ) ?? null
  );
};

/** P2025: el update no encontró la fila (no existe o ya estaba anulada). */
export const isRecordNotFound = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2025';
