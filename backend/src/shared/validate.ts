import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError, ERROR_CODES } from './errors';

interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

function collectFieldErrors(
  issues: Array<{ path: PropertyKey[]; message: string }>,
  prefix?: string
): Record<string, string[]> {
  const errors: Record<string, string[]> = {};

  for (const issue of issues) {
    const pathParts = issue.path.map(String);
    const baseKey = pathParts.length > 0 ? pathParts.join('.') : '_root';
    const key = prefix ? `${prefix}.${baseKey}` : baseKey;
    if (!errors[key]) {
      errors[key] = [];
    }
    errors[key].push(issue.message);
  }

  return errors;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const details: Record<string, string[]> = {};

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        Object.assign(details, collectFieldErrors(result.error.issues));
      } else {
        req.body = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        Object.assign(details, collectFieldErrors(result.error.issues, 'query'));
      }
    }

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        Object.assign(details, collectFieldErrors(result.error.issues, 'params'));
      } else {
        req.params = result.data as Record<string, string>;
      }
    }

    if (Object.keys(details).length > 0) {
      next(new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Validation failed', details));
      return;
    }

    next();
  };
}

