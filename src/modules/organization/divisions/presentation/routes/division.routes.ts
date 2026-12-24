import { Router } from 'express';
import { DivisionController } from '../controller/divison.controller';
import { authenticate, requirePermission } from '../../../../auth';
import { validationErrorMiddleware } from '../../../../../shared/middleware/validation-error.middleware';
import {
  createDivisionSchema,
  divisionIdSchema,
  listDivisionSchema,
  updateDivisionSchema,
} from '../schema/division.schema';

export const DivisionRouter = (controller: DivisionController): Router => {
  const router = Router();

  router.get(
    '/',
    authenticate,
    requirePermission('organizacion:leer'),
    validationErrorMiddleware(listDivisionSchema),
    controller.list,
  );
  router.get(
    '/:id',
    authenticate,
    requirePermission('organizacion:leer'),
    validationErrorMiddleware(divisionIdSchema),
    controller.getDivisionById,
  );
  router.post(
    '/',
    authenticate,
    requirePermission('organizacion:crear'),
    validationErrorMiddleware(createDivisionSchema),
    controller.create,
  );
  router.patch(
    '/:id',
    authenticate,
    requirePermission('organizacion:editar'),
    validationErrorMiddleware(updateDivisionSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    authenticate,
    requirePermission('organizacion:anular'),
    validationErrorMiddleware(divisionIdSchema),
    controller.remove,
  );
  return router;
};
