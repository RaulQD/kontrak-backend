import { Prisma } from '../../../../../generated/prisma/client';

type DriverAdapterMeta = {
  driverAdapterError?: { cause?: { originalMessage?: string } };
};

/**
 * true si el error es un P2002 del índice único `positions_name_key`.
 * Con el adaptador pg, Prisma no llena `meta.target`: se lee el nombre del
 * índice en el mensaje de Postgres, entre comillas ("…") o entre « » según
 * `lc_messages`. Es la misma técnica que branches/prisma-error.ts.
 */
export const isDuplicateName = (error: unknown): boolean => {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }
  const meta = error.meta as DriverAdapterMeta | undefined;
  const message = meta?.driverAdapterError?.cause?.originalMessage ?? '';
  return /["«]positions_name_key["»]/.test(message);
};

/** P2025: el update no encontró la fila (no existe o ya estaba anulada). */
export const isRecordNotFound = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2025';
