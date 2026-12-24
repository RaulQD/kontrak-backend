import { Router } from 'express';
import { authenticate } from '../../../../auth';
import { validationErrorMiddleware } from '../../../../../shared/middleware/validation-error.middleware';
import { UbigeoController } from '../controller/ubigeo.controller';
import { departmentIdSchema, provinceIdSchema } from '../schema/ubigeo.schema';

/**
 * Sin requirePermission: es un catálogo público del INEI que usan varios
 * formularios (sedes, colaboradores). Basta con estar autenticado.
 */
export const UbigeoRouter = (controller: UbigeoController): Router => {
  const router = Router();

  router.get('/departments', authenticate, controller.departments);
  router.get(
    '/departments/:departmentId/provinces',
    authenticate,
    validationErrorMiddleware(departmentIdSchema),
    controller.provinces,
  );
  router.get(
    '/provinces/:provinceId/districts',
    authenticate,
    validationErrorMiddleware(provinceIdSchema),
    controller.districts,
  );

  return router;
};
