import type { OrganizationWorkflowErrorCode } from '@medcore/shared/errors';

export type { OrganizationWorkflowErrorCode };

export class OrganizationWorkflowError extends Error {
  readonly code: OrganizationWorkflowErrorCode;

  constructor(code: OrganizationWorkflowErrorCode) {
    super(code);
    this.code = code;
    this.name = 'OrganizationWorkflowError';
  }
}
