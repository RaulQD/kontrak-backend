import {
  Branch,
  BranchKind,
  BranchPatch,
  BranchProps,
} from '../../domain/entities/branch.entity';

export type BranchOutput = { id: string } & BranchProps & {
    createdAt: string;
    updatedAt: string;
  };

export type CreateBranchInput = {
  code: string;
  name: string;
  kind: BranchKind;
  address?: string | null | undefined;
  ubigeoId?: string | null | undefined;
  sunatEstablishmentCode?: string | null | undefined;
};

export type UpdateBranchInput = BranchPatch;

export const toBranchOutput = (branch: Branch): BranchOutput => ({
  id: branch.id,
  ...branch.toProps(),
  createdAt: branch.createdAt.toISOString(),
  updatedAt: branch.updatedAt.toISOString(),
});
