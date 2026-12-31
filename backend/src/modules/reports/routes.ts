/**
 * @frontend GET /api/v1/reports/sales
 * - Page: `/reports` (Sales tab)
 * - Roles: `BUSINESS_ADMIN` only (`reports:read`). Others get `403 FORBIDDEN`.
 * - Query params: `from`, `to` (`YYYY-MM-DD` Addis Ababa day or ISO datetime with offset),
 *   `status` (`PENDING | CONFIRMED | COMPLETED | CANCELLED`, defaults to `REVENUE_STATUSES`),
 *   `page` (default `1`), `pageSize` (`1..100`, default `20`).
 * - Response type: `SalesReportResponse` (`./contract`).
 * - Empty state: `{ items: [], page, pageSize, total: 0, summary: { totalSales: "0.00", orderCount: 0 } }`.
 * - Errors: `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `403 BUSINESS_NOT_ACTIVE`.
 * - Example:
 *   fetch(`${API_URL}/api/v1/reports/sales?from=2026-12-01&to=2026-12-20&page=1`,
 *         { credentials: 'include' })
 *
 * @frontend GET /api/v1/reports/stock
 * - Page: `/reports` (Stock tab)
 * - Roles: `BUSINESS_ADMIN`, `STOREKEEPER` (`reports:stock`). Others get `403 FORBIDDEN`.
 * - Query params: `from`, `to` (validated only; stock is current snapshot), `page`, `pageSize` (`1..100`).
 * - Response type: `StockReportResponse` (`./contract`).
 * - Empty state: `{ items: [], page, pageSize, total: 0 }`.
 * - Errors: `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `403 BUSINESS_NOT_ACTIVE`.
 * - Example:
 *   fetch(`${API_URL}/api/v1/reports/stock?page=1&pageSize=20`,
 *         { credentials: 'include' })
 *
 * @frontend GET /api/v1/reports/sales.csv
 * - Page: `/reports` (Sales tab -> Export CSV button)
 * - Roles: `BUSINESS_ADMIN` only (`reports:read`).
 * - Query params: Same as `/reports/sales` (never truncated; streamed in 1,000-row batches).
 * - Response: `text/csv; charset=utf-8` attachment `sales-YYYY-MM-DD.csv` (UTF-8 BOM prefixed).
 * - Errors: JSON `ErrorResponse` (`400`, `401`, `403`, or `500` if first DB query fails before streaming).
 * - Example (Option B fetch-as-blob):
 *   fetch(`${API_URL}/api/v1/reports/sales.csv?from=2026-12-01&to=2026-12-20`,
 *         { credentials: 'include' })
 *
 * @frontend GET /api/v1/reports/stock.csv
 * - Page: `/reports` (Stock tab -> Export CSV button)
 * - Roles: `BUSINESS_ADMIN`, `STOREKEEPER` (`reports:stock`).
 * - Query params: Same as `/reports/stock` (never truncated; streamed in 1,000-row batches).
 * - Response: `text/csv; charset=utf-8` attachment `stock-YYYY-MM-DD.csv` (UTF-8 BOM prefixed).
 * - Errors: JSON `ErrorResponse` (`400`, `401`, `403`, or `500` if first DB query fails before streaming).
 * - Example (Option A same-site top-level link):
 *   `<a href={`${API_URL}/api/v1/reports/stock.csv`}>Download Stock CSV</a>`
 */

import { Router, type NextFunction, type Response } from 'express';
import { requireAuth } from '../../shared/auth';
import { withDbReadRetry } from '../../shared/db';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import { formatCsvFilename } from './csv';
import {
  businessReportQuerySchema,
  purchaseReportQuerySchema,
  reportQuerySchema,
  salesReportQuerySchema,
  type BusinessReportQuery,
  type PurchaseReportQuery,
  type ReportQuery,
  type SalesReportQuery,
} from './schema';
import {
  businessReport,
  purchaseReport,
  salesReport,
  stockReport,
  streamPurchaseCsv,
  streamSalesCsv,
  streamStockCsv,
} from './service';

export const reportsRouter = Router();

// FRONTEND: Responses are private business data; never cache in browser or proxy.
reportsRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

reportsRouter.use(requireAuth);

reportsRouter.get(
  '/sales',
  requirePermission('reports:read'),
  validate({ query: salesReportQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await withDbReadRetry(() =>
        salesReport(req.ctx!, req.query as Record<string, unknown>)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

reportsRouter.get(
  '/stock',
  requirePermission('reports:stock'),
  validate({ query: reportQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await withDbReadRetry(() =>
        stockReport(req.ctx!, req.query as Record<string, unknown>)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

reportsRouter.get(
  '/business',
  requirePermission('reports:read'),
  validate({ query: businessReportQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await withDbReadRetry(() =>
        businessReport(req.ctx!, req.query as BusinessReportQuery)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Streams a CSV download. The first chunk is read before any header is sent, so
 * an error in the first query still reaches the client as a JSON error.
 */
async function sendCsv(
  res: Response,
  next: NextFunction,
  name: string,
  generator: AsyncGenerator<string>
): Promise<void> {
  try {
    const first = await generator.next();
    res
      .status(200)
      .set('Content-Type', 'text/csv; charset=utf-8')
      .set('Content-Disposition', `attachment; filename="${formatCsvFilename(name)}"`);
    if (!first.done) {
      res.write(first.value);
    }
    for await (const chunk of generator) {
      res.write(chunk);
    }
    res.end();
  } catch (err) {
    if (res.headersSent) {
      res.destroy(err instanceof Error ? err : new Error(String(err)));
      return;
    }
    next(err);
  }
}

reportsRouter.get(
  '/purchases',
  requirePermission('reports:read'),
  validate({ query: purchaseReportQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await withDbReadRetry(() =>
        purchaseReport(req.ctx!, req.query as PurchaseReportQuery)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

reportsRouter.get(
  '/sales.csv',
  requirePermission('reports:read'),
  validate({ query: salesReportQuerySchema }),
  (req, res, next) =>
    sendCsv(res, next, 'sales', streamSalesCsv(req.ctx!, req.query as SalesReportQuery))
);

reportsRouter.get(
  '/stock.csv',
  requirePermission('reports:stock'),
  validate({ query: reportQuerySchema }),
  (req, res, next) =>
    sendCsv(res, next, 'stock', streamStockCsv(req.ctx!, req.query as ReportQuery))
);

reportsRouter.get(
  '/purchases.csv',
  requirePermission('reports:read'),
  validate({ query: purchaseReportQuerySchema }),
  (req, res, next) =>
    sendCsv(res, next, 'purchases', streamPurchaseCsv(req.ctx!, req.query as PurchaseReportQuery))
);
