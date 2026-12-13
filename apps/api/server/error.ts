import { OrganizationWorkflowError } from '@medcore/organization/errors';
import type { ApiErrorCode, ApiErrorResponse } from '@medcore/shared/errors';
import { HTTPError, defineErrorHandler } from 'nitro';
import type { H3Event, HTTPEvent } from 'nitro/h3';

import { AppError } from '#utils/app-error.ts';
import { toOrganizationAppError } from '#utils/organization.ts';

function statusToErrorCode(status: number): ApiErrorCode {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 405:
      return 'METHOD_NOT_ALLOWED';
    case 409:
      return 'CONFLICT';
    case 410:
      return 'GONE';
    default:
      return 'INTERNAL_ERROR';
  }
}

function findOrganizationWorkflowError(
  error: unknown,
): OrganizationWorkflowError | null {
  if (error instanceof OrganizationWorkflowError) {
    return error;
  }

  if (error && typeof error === 'object' && 'cause' in error) {
    const cause = (error as { cause?: unknown }).cause;

    if (cause instanceof OrganizationWorkflowError) {
      return cause;
    }

    if (
      cause &&
      typeof cause === 'object' &&
      'cause' in cause &&
      (cause as { cause?: unknown }).cause instanceof OrganizationWorkflowError
    ) {
      return (cause as { cause: OrganizationWorkflowError }).cause;
    }
  }

  return null;
}

function buildErrorHeaders(
  error: HTTPError,
  event: HTTPEvent,
  unhandled: boolean,
): Headers {
  const headers = new Headers(unhandled ? undefined : error.headers);
  const res = 'res' in event ? (event as H3Event).res : undefined;

  if (res) {
    for (const cookie of res.headers.getSetCookie()) {
      headers.append('set-cookie', cookie);
    }

    for (const [name, value] of res.errHeaders) {
      if (name === 'set-cookie') {
        headers.append(name, value);
      } else {
        headers.set(name, value);
      }
    }
  }

  headers.set('content-type', 'application/json; charset=utf-8');
  return headers;
}

function jsonError(body: ApiErrorResponse, headers: Headers): Response {
  return new Response(JSON.stringify(body), {
    status: body.statusCode,
    headers,
  });
}

export default defineErrorHandler((error, event) => {
  if (error instanceof AppError) {
    const headers = buildErrorHeaders(error, event, false);

    return jsonError(
      {
        statusCode: error.status,
        code: error.code,
        message: error.message,
        ...(error.issues ? { issues: error.issues } : {}),
      },
      headers,
    );
  }

  const workflowError = findOrganizationWorkflowError(error);

  if (workflowError) {
    const appError = toOrganizationAppError(workflowError);
    const headers = buildErrorHeaders(error, event, true);

    return jsonError(
      {
        statusCode: appError.status,
        code: appError.code,
        message: appError.message,
      },
      headers,
    );
  }

  const unhandled = error.unhandled ?? !HTTPError.isError(error);

  if (!unhandled) {
    const status = error.status || 500;
    const headers = buildErrorHeaders(error, event, false);

    return jsonError(
      {
        statusCode: status,
        code: statusToErrorCode(status),
        message: error.message || error.statusText || 'Request failed',
      },
      headers,
    );
  }

  const headers = buildErrorHeaders(error, event, true);

  return jsonError(
    {
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    },
    headers,
  );
});
