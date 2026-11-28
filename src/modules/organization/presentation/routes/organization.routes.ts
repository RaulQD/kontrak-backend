import { Router } from 'express';
import { authenticate, requirePermission } from '../../../auth';
import { validationErrorMiddleware } from '../../../../shared/middleware/validation-error.middleware';
import { EmployerController } from '../controllers/employer.controller';
import { updateEmployerSchema } from '../schemas/employer.schema';

export const OrganizationRouter = (controller: EmployerController): Router => {
  const router = Router();

  router.get(
    '/employer',
    authenticate,
    requirePermission('organizacion:leer'),
    controller.getEmployer,
  );
  router.put(
    '/employer',
    authenticate,
    requirePermission('organizacion:editar'),
    validationErrorMiddleware(updateEmployerSchema),
    controller.updateEmployer,
  );

  return router;
};
