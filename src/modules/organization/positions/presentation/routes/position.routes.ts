import { Router } from 'express';
import { authenticate, requirePermission } from '../../../../auth';
import { validationErrorMiddleware } from '../../../../../shared/middleware/validation-error.middleware';
import { PositionController } from '../controller/position.controller';
import {
  createPositionSchema,
  listPositionsSchema,
  positionIdSchema,
  updatePositionSchema,
} from '../schema/position.schema';

/** Mismos permisos que sedes: no hay permisos nuevos ni hace falta el seed. */
export const PositionRouter = (controller: PositionController): Router => {
  const router = Router();

  router.get(
    '/',
    authenticate,
    requirePermission('organizacion:leer'),
    validationErrorMiddleware(listPositionsSchema),
    controller.list,
  );
  router.get(
    '/:id',
    authenticate,
    requirePermission('organizacion:leer'),
    validationErrorMiddleware(positionIdSchema),
    controller.getPositionById,
  );
  router.post(
    '/',
    authenticate,
    requirePermission('organizacion:crear'),
    validationErrorMiddleware(createPositionSchema),
    controller.create,
  );
  router.patch(
    '/:id',
    authenticate,
    requirePermission('organizacion:editar'),
    validationErrorMiddleware(updatePositionSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    authenticate,
    requirePermission('organizacion:anular'),
    validationErrorMiddleware(positionIdSchema),
    controller.remove,
  );
  return router;
};
