import { Prisma, type RestockRun } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { buildBusinessForecast } from './forecast';
import type { RestockForecastDTO, RestockRunDTO } from './schema';

const RUN_RETENTION_DAYS = 30;
const MS_PER_DAY = 86_400_000;

function toRunDTO(run: RestockRun): RestockRunDTO {
  return {
    id: run.id,
    trigger: run.trigger,
    createdAt: run.createdAt.toISOString(),
    productsEvaluated: run.productsEvaluated,
    recommendedCount: run.recommendedCount,
    insufficientHistoryCount: run.insufficientHistoryCount,
    items: run.items as unknown as RestockForecastDTO[],
  };
}

async function buildRunData(businessId: string, now: Date) {
  const { items } = await buildBusinessForecast(businessId, now);
  return {
    businessId,
    createdAt: now,
    productsEvaluated: items.length,
    recommendedCount: items.filter((i) => i.suggestedQty > 0).length,
    insufficientHistoryCount: items.filter((i) => i.insufficientHistory).length,
    items: items as unknown as Prisma.InputJsonValue,
  };
}

async function pruneOldRuns(
  tx: Prisma.TransactionClient,
  businessId: string,
  now: Date
): Promise<void> {
  await tx.restockRun.deleteMany({
    where: {
      businessId,
      createdAt: { lt: new Date(now.getTime() - RUN_RETENTION_DAYS * MS_PER_DAY) },
    },
  });
}

export async function runRestockOnDemand(
  ctx: TenantCtx,
  now: Date = new Date()
): Promise<RestockRunDTO> {
  const data = await buildRunData(ctx.businessId, now);
  return prisma.$transaction(async (tx) => {
    const run = await tx.restockRun.create({
      data: { ...data, trigger: 'ON_DEMAND', createdBy: ctx.userId },
    });
    await pruneOldRuns(tx, ctx.businessId, now);
    await writeAudit(ctx, 'restock.run', 'RestockRun', run.id, tx);
    return toRunDTO(run);
  });
}

/**
 * Stores the nightly run for one business. The unique (businessId, nightlyDate)
 * key makes this safe to repeat: returns false if that night is already stored.
 */
export async function runRestockNightlyForBusiness(
  businessId: string,
  nightlyDate: string,
  now: Date = new Date()
): Promise<boolean> {
  const data = await buildRunData(businessId, now);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.restockRun.create({ data: { ...data, trigger: 'NIGHTLY', nightlyDate } });
      await pruneOldRuns(tx, businessId, now);
    });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return false;
    }
    throw err;
  }
}

export async function getLatestRestockRun(ctx: TenantCtx): Promise<RestockRunDTO> {
  const run = await withDbReadRetry(() =>
    prisma.restockRun.findFirst({
      where: { businessId: ctx.businessId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
  );
  if (!run) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'No restock run has been recorded yet');
  }
  return toRunDTO(run);
}
