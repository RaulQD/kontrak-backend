import { z } from 'zod';
import { LEGAL_REP_DOC_PATTERNS } from '../../domain/entities/employer.entity';
import { isValidRuc } from '../../domain/ruc';

const requiredText = (max: number) =>
  z
    .string({ error: 'Es obligatorio' })
    .trim()
    .min(1, 'Es obligatorio')
    .max(max, `Máximo ${max} caracteres`);

const DOC_MESSAGES = {
  DNI: 'El DNI debe tener exactamente 8 dígitos',
  CE: 'El CE debe tener entre 9 y 12 caracteres alfanuméricos',
} as const;

/** PUT: reemplaza los datos completos, así que los seis campos son obligatorios. */
export const updateEmployerSchema = z.object({
  body: z
    .strictObject({
      ruc: z
        .string({ error: 'Es obligatorio' })
        .trim()
        .refine(
          isValidRuc,
          'El RUC debe tener 11 dígitos y un dígito verificador válido',
        ),
      legalName: requiredText(200),
      address: requiredText(300),
      legalRepName: requiredText(150),
      legalRepDocType: z.enum(['DNI', 'CE'], { error: 'Debe ser DNI o CE' }),
      legalRepDocNumber: z
        .string({ error: 'Es obligatorio' })
        .transform((value) => value.replace(/\s+/g, '').toUpperCase()),
    })
    .superRefine((body, ctx) => {
      if (
        !LEGAL_REP_DOC_PATTERNS[body.legalRepDocType].test(
          body.legalRepDocNumber,
        )
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['legalRepDocNumber'],
          message: DOC_MESSAGES[body.legalRepDocType],
        });
      }
    }),
});

export type UpdateEmployerBody = z.infer<typeof updateEmployerSchema>['body'];
