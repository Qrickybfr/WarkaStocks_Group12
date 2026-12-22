import type { Role } from '@prisma/client';
import type { CookieOptions } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../../config/env';

export const SESSION_COOKIE_NAME = 'ws_session';
export const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60; // 12 hours

export interface SessionPayload {
  userId: string;
  businessId: string | null;
  role: Role;
  iat?: number;
}

function getJwtSecretKey(): Uint8Array {
  return new TextEncoder().encode(env.JWT_SECRET);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    businessId: payload.businessId,
    role: payload.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecretKey());
}

export async function verifySession(token: string): Promise<SessionPayload> {
  const { payload } = await jwtVerify(token, getJwtSecretKey(), {
    algorithms: ['HS256'],
  });

  if (typeof payload.sub !== 'string' || typeof payload.role !== 'string') {
    throw new Error('Invalid session payload');
  }

  return {
    userId: payload.sub,
    businessId: typeof payload.businessId === 'string' ? payload.businessId : null,
    role: payload.role as Role,
    ...(typeof payload.iat === 'number' ? { iat: payload.iat } : {}),
  };
}

export function getSessionCookieOptions(isProd = env.NODE_ENV === 'production'): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: SESSION_MAX_AGE_SECONDS * 1000,
    path: '/',
  };
}

