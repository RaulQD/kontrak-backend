import { Router } from 'express';
import { BranchController } from '../controller/branch.controller';
import { authenticate, requirePermission } from '../../../../auth';
import { validationErrorMiddleware } from '../../../../../shared/middleware/validation-error.middleware';
import {
  branchIdSchema,
  createBranchSchema,
  listBranchesSchema,
  updateBranchSchema,
} from '../schema/branch.schema';

export const BranchRouter = (controller: BranchController): Router => {
  const router = Router();

  router.get(
    '/',
    authenticate,
    requirePermission('organizacion:leer'),
    validationErrorMiddleware(listBranchesSchema),
    controller.list,
  );
  router.get(
    '/:id',
    authenticate,
    requirePermission('organizacion:leer'),
    validationErrorMiddleware(branchIdSchema),
    controller.getBranchById,
  );
  router.post(
    '/',
    authenticate,
    requirePermission('organizacion:crear'),
    validationErrorMiddleware(createBranchSchema),
    controller.create,
  );
  router.patch(
    '/:id',
    authenticate,
    requirePermission('organizacion:editar'),
    validationErrorMiddleware(updateBranchSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    authenticate,
    requirePermission('organizacion:anular'),
    validationErrorMiddleware(branchIdSchema),
    controller.remove,
  );
  return router;
};
