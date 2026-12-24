import { Router } from 'express';
import { EmployerController } from '../controllers/employer.controller';
import { updateEmployerSchema } from '../schemas/employer.schema';
import { authenticate, requirePermission } from '../../../../auth';
import { validationErrorMiddleware } from '../../../../../shared/middleware/validation-error.middleware';

export const EmployerRouter = (controller: EmployerController): Router => {
  const router = Router();

  router.get(
    '/',
    authenticate,
    requirePermission('organizacion:leer'),
    controller.getEmployer,
  );
  router.put(
    '/',
    authenticate,
    requirePermission('organizacion:editar'),
    validationErrorMiddleware(updateEmployerSchema),
    controller.updateEmployer,
  );

  return router;
};
