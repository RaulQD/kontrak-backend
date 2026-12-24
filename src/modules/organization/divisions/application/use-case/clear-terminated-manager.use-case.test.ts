import { describe, expect, it, vi } from 'vitest';
import type { IDivisionRepository } from '../port/division.port';
import type { UnitRef } from '../../../unit-ref';
import { ClearTerminatedManagerUseCase } from './clear-terminated-manager.use-case';
import {
  CONTEXT,
  MANAGER_ID,
} from '../../../../../../tests/helpers/division-fakes';

const VALET: UnitRef = {
  id: 'd1a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b5c',
  name: 'Valet',
  isActive: true,
  annulled: false,
};
const PLAYAS: UnitRef = {
  id: 'e1f2a3b4-c5d6-4e7f-9a0b-1c2d3e4f5a6b',
  name: 'Playas',
  // Inactiva pero no anulada: también deja de tenerlo como jefe.
  isActive: false,
  annulled: false,
};

const makeUseCase = (managed: UnitRef[]) => {
  const repository = {
    findManagedBy: vi.fn().mockResolvedValue(managed),
    clearManager: vi.fn().mockResolvedValue(managed.length),
  };
  const useCase = new ClearTerminatedManagerUseCase(
    repository as unknown as IDivisionRepository,
    () => CONTEXT,
  );
  return { useCase, repository };
};

describe('ClearTerminatedManagerUseCase (US-022, D12)', () => {
  it('si no dirigía ninguna división, no escribe nada', async () => {
    const { useCase, repository } = makeUseCase([]);

    await useCase.execute(MANAGER_ID);

    expect(repository.findManagedBy).toHaveBeenCalledWith(MANAGER_ID);
    expect(repository.clearManager).not.toHaveBeenCalled();
  });

  it('quita al jefe de cada división vigente, con una auditoría por división', async () => {
    const { useCase, repository } = makeUseCase([VALET, PLAYAS]);

    await useCase.execute(MANAGER_ID);

    expect(repository.clearManager).toHaveBeenCalledOnce();
    expect(repository.clearManager).toHaveBeenCalledWith(MANAGER_ID, [
      {
        ...CONTEXT,
        action: 'UPDATE',
        entityType: 'divisions',
        entityId: VALET.id,
        oldValues: { managerEmployeeId: MANAGER_ID },
        newValues: { managerEmployeeId: null },
      },
      {
        ...CONTEXT,
        action: 'UPDATE',
        entityType: 'divisions',
        entityId: PLAYAS.id,
        oldValues: { managerEmployeeId: MANAGER_ID },
        newValues: { managerEmployeeId: null },
      },
    ]);
  });

  it('si la base falla, el error sube: el bus lo registra con el requestId', async () => {
    const { useCase, repository } = makeUseCase([VALET]);
    repository.clearManager.mockRejectedValue(new Error('se cayó la base'));

    await expect(useCase.execute(MANAGER_ID)).rejects.toThrow(
      'se cayó la base',
    );
  });
});
