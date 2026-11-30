import { z } from 'zod';
import { BRANCH_KINDS } from '../../domain/entities/branch.entity';

// D3: sin espacios a los lados y en mayúsculas antes de validar el formato.
const code = z
  .string({ error: 'Es obligatorio' })
  .trim()
  .toUpperCase()
  .min(1, 'Es obligatorio')
  .max(20, 'Máximo 20 caracteres')
  .regex(/^[A-Z0-9-]+$/, 'Solo letras, dígitos y guiones');

const requiredText = (max: number) =>
  z
    .string({ error: 'Es obligatorio' })
    .trim()
    .min(1, 'Es obligatorio')
    .max(max, `Máximo ${max} caracteres`);

/** Opcional: se puede omitir o enviar null (borra el valor), pero no vacío. */
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'No puede estar vacío: envía null para borrarlo')
    .max(max, `Máximo ${max} caracteres`)
    .nullable()
    .optional();

const kind = z.enum(BRANCH_KINDS, { error: 'Debe ser PLAYA u OFICINA' });

const ubigeoId = z
  .string()
  .regex(/^\d{6}$/, 'El ubigeo debe tener 6 dígitos')
  .nullable()
  .optional();

const sunatEstablishmentCode = z
  .string()
  .trim()
  .regex(/^\d{4}$/, 'El código de establecimiento SUNAT debe tener 4 dígitos')
  .nullable()
  .optional();

export const listBranchesSchema = z.object({
  query: z.strictObject({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z
      .string()
      .trim()
      .min(2, 'La búsqueda requiere al menos 2 caracteres')
      .optional(),
    kind: kind.optional(),
  }),
});

export const branchIdSchema = z.object({
  params: z.object({ id: z.uuid('El id debe ser un UUID') }),
});

export const createBranchSchema = z.object({
  body: z.strictObject({
    code,
    name: requiredText(200),
    address: nullableText(300),
    ubigeoId,
    kind: kind.default('PLAYA'),
    sunatEstablishmentCode,
  }),
});

export const updateBranchSchema = z.object({
  params: branchIdSchema.shape.params,
  body: z
    .strictObject({
      // No aceptan null: se pueden cambiar, no borrar.
      code: code.optional(),
      name: requiredText(200).optional(),
      kind: kind.optional(),
      // Aceptan null para borrar el valor.
      address: nullableText(300),
      ubigeoId,
      sunatEstablishmentCode,
    })
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Debe enviar al menos un campo',
    }),
});

export type ListBranchesQuery = z.infer<typeof listBranchesSchema>['query'];
export type CreateBranchBody = z.infer<typeof createBranchSchema>['body'];
export type UpdateBranchBody = z.infer<typeof updateBranchSchema>['body'];
