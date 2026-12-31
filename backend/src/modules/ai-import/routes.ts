import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { aiImportLimiter } from '../../shared/http/rateLimit';
import { runIdempotent } from '../../shared/idempotency';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import { confirmImportSchema, importIdParamsSchema } from './schema';
import * as aiImportService from './service';

const readPhoto = express.raw({
  type: ['image/jpeg', 'image/png', 'image/webp'],
  limit: '5mb',
});

function readPhotoBody(req: Request, res: Response, next: NextFunction): void {
  readPhoto(req, res, (err?: unknown) => {
    if ((err as { type?: string } | undefined)?.type === 'entity.too.large') {
      next(new AppError(ERROR_CODES.VALIDATION_FAILED, 413, 'The photo must be 5 MB or smaller'));
      return;
    }
    next(err);
  });
}

export const aiImportRouter = Router();

aiImportRouter.use(requireAuth, requirePermission('stock:import'));

aiImportRouter.post('/extract', aiImportLimiter, readPhotoBody, async (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body)) {
      throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Choose a JPEG, PNG or WebP photo');
    }
    res.status(201).json(await aiImportService.extractImport(tenantCtx(req), req.body));
  } catch (err) {
    next(err);
  }
});

aiImportRouter.post('/confirm', validate({ body: confirmImportSchema }), async (req, res, next) => {
  try {
    const ctx = tenantCtx(req);
    const key = req.header('Idempotency-Key')?.trim();
    if (!key) {
      throw new AppError(
        ERROR_CODES.VALIDATION_FAILED,
        400,
        'Idempotency-Key header is required',
        { 'Idempotency-Key': ['Header is required'] }
      );
    }
    const result = await runIdempotent(
      ctx,
      key,
      'POST /api/v1/ai/import/confirm',
      (tx) => aiImportService.confirmImport(ctx, req.body, tx!),
      { requestBody: req.body, timeout: 30_000 }
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

aiImportRouter.get('/:id', validate({ params: importIdParamsSchema }), async (req, res, next) => {
  try {
    res.status(200).json(await aiImportService.getImport(tenantCtx(req), req.params.id));
  } catch (err) {
    next(err);
  }
});
