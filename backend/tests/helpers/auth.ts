import type { Role } from '@prisma/client';
import { SESSION_COOKIE_NAME, signSession } from '../../src/shared/auth';
import type { RequestContext } from '../../src/shared/context';

export interface LoginAsOptions {
  businessId?: string | null;
  userId?: string;
}

export async function loginAs(
  role: Role,
  business?: string | LoginAsOptions
): Promise<{
  token: string;
  cookieHeader: string;
  ctx: RequestContext;
}> {
  const opts: LoginAsOptions =
    typeof business === 'string' ? { businessId: business } : (business ?? {});

  const businessId =
    role === 'SUPER_ADMIN' ? null : (opts.businessId ?? 'biz-test-1');
  const userId = opts.userId ?? `user-${role.toLowerCase()}`;

  const ctx: RequestContext = {
    businessId,
    userId,
    role,
  };

  const token = await signSession(ctx);

  return {
    token,
    cookieHeader: `${SESSION_COOKIE_NAME}=${token}`,
    ctx,
  };
}

