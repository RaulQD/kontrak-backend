import { z } from 'zod';
import {
  DEPARTMENT_ID_PATTERN,
  PROVINCE_ID_PATTERN,
} from '../../domain/ubigeo';

export const departmentIdSchema = z.object({
  params: z.object({
    departmentId: z
      .string()
      .regex(DEPARTMENT_ID_PATTERN, 'El departamento debe tener 2 dígitos'),
  }),
});

export const provinceIdSchema = z.object({
  params: z.object({
    provinceId: z
      .string()
      .regex(PROVINCE_ID_PATTERN, 'La provincia debe tener 4 dígitos'),
  }),
});
