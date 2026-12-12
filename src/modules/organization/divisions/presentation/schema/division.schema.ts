import { z } from 'zod';

const code = z
  .string({ error: 'El código es obligartorio' })
  .trim()
  .toUpperCase()
  .min(1, 'El código es obligatorio')
  .max(20, 'Máximo 20 caracteres')
  .regex(/^[A-Z0-9-]+$/, 'Solo letras, dígitos y guiones');

const name = z
  .string({ error: 'Es obligatorio' })
  .trim()
  .min(1, 'Es obligatorio')
  .max(200, 'Máximo 200 caracteres');

/** Opcional: se puede omitir o enviar null (sin jefe). */
const managerEmployeeId = z.uuid('Debe ser un UUID').nullable().optional();

export const listDivisionSchema = z.object({
  query: z.strictObject({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z
      .string()
      .trim()
      .min(2, 'La búsqueda requiere al menos 2 caracteres')
      .optional(),
  }),
});

export const divisionIdSchema = z.object({
  params: z.object({ id: z.uuid('El id debe ser un UUID') }),
});

export const createDivisionSchema = z.object({
  body: z.strictObject({
    code,
    name,
    managerEmployeeId,
  }),
});
export const updateDivisionSchema = z.object({
  params: divisionIdSchema.shape.params,
  body: z
    .strictObject({
      code: code.optional(),
      name: name.optional(),
      managerEmployeeId,
    })
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Debe enviar al menos un campo',
    }),
});

export type ListDivisionsQuery = z.infer<typeof listDivisionSchema>['query'];
export type CreateDivisionBody = z.infer<typeof createDivisionSchema>['body'];
export type UpdateDivisionBody = z.infer<typeof updateDivisionSchema>['body'];
