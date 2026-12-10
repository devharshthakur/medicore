import type { ApiErrorCode, ApiErrorIssue } from '@medcore/shared/errors';
import { HTTPError } from 'nitro';

export interface AppErrorOptions {
  status: number;
  code: ApiErrorCode;
  message: string;
  issues?: ApiErrorIssue[];
  headers?: HeadersInit;
}

export class AppError extends HTTPError {
  readonly code: ApiErrorCode;
  readonly issues?: ApiErrorIssue[];

  constructor(options: AppErrorOptions) {
    super({
      status: options.status,
      message: options.message,
      headers: options.headers,
      data: options.issues
        ? { code: options.code, issues: options.issues }
        : { code: options.code },
    });
    this.code = options.code;
    this.issues = options.issues;
  }
}
