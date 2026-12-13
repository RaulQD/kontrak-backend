import { z } from 'zod';
import {
  RISK_LEVELS,
  SALARY_PATTERN,
  SUNAT_OCCUPATION_CODE_PATTERN,
} from '../../domain/entities/position.entity';

// D1: la entidad lo pasa a mayúsculas y deja un solo espacio entre palabras.
const name = z
  .string({ error: 'Es obligatorio' })
  .trim()
  .min(1, 'Es obligatorio')
  .max(200, 'Máximo 200 caracteres');

const sctrRiskLevel = z.enum(RISK_LEVELS, { error: 'Debe ser BAJO o ALTO' });

const requiresSctr = z.boolean({ error: 'Debe ser true o false' });

/**
 * D4: llega como número (1500.5) o como texto ("1500.50"); se valida como
 * texto, sin pasar por cálculos de punto flotante. null borra el valor.
 */
const salary = z
  .union([z.number(), z.string()], { error: 'Debe ser un monto' })
  .transform((value) => String(value).trim())
  .pipe(
    z
      .string()
      .regex(
        SALARY_PATTERN,
        'Debe ser un monto de hasta 10 enteros y 2 decimales, sin signo',
      ),
  )
  .nullable()
  .optional();

const sunatOccupationCode = z
  .string()
  .trim()
  .regex(
    SUNAT_OCCUPATION_CODE_PATTERN,
    'El código de ocupación SUNAT debe tener 6 dígitos',
  )
  .nullable()
  .optional();

/** División del puesto (D12). null la quita. */
const divisionId = z.uuid('Debe ser un UUID').nullable().optional();

export const listPositionsSchema = z.object({
  query: z.strictObject({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z
      .string()
      .trim()
      .min(2, 'La búsqueda requiere al menos 2 caracteres')
      .optional(),
    sctrRiskLevel: sctrRiskLevel.optional(),
    requiresSctr: z
      .enum(['true', 'false'], { error: 'Debe ser true o false' })
      .transform((value) => value === 'true')
      .optional(),
    divisionId: z.uuid('Debe ser un UUID').optional(),
  }),
});
export const positionIdSchema = z.object({
  params: z.object({ id: z.uuid('El id debe ser un UUID') }),
});

export const createPositionSchema = z.object({
  body: z.strictObject({
    name,
    sctrRiskLevel: sctrRiskLevel.default('BAJO'),
    requiresSctr: requiresSctr.default(false),
    minSalary: salary,
    maxSalary: salary,
    sunatOccupationCode,
    divisionId,
  }),
});

export const updatePositionSchema = z.object({
  params: positionIdSchema.shape.params,
  body: z
    .strictObject({
      // No aceptan null: se pueden cambiar, no borrar.
      name: name.optional(),
      sctrRiskLevel: sctrRiskLevel.optional(),
      requiresSctr: requiresSctr.optional(),
      // Aceptan null para borrar el valor.
      minSalary: salary,
      maxSalary: salary,
      sunatOccupationCode,
      divisionId,
    })
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Debe enviar al menos un campo',
    }),
});

export type ListPositionsQuery = z.infer<typeof listPositionsSchema>['query'];
export type CreatePositionBody = z.infer<typeof createPositionSchema>['body'];
export type UpdatePositionBody = z.infer<typeof updatePositionSchema>['body'];
