import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { z } from 'zod';
import { hashPassword } from '../shared/auth/password';
import { pool, prisma } from '../shared/db';

const emailSchema = z.string().trim().toLowerCase().email('Please provide a valid email address');
const nameSchema = z.string().trim().min(2, 'Name must be at least 2 characters').max(100);
const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

async function promptHidden(question: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
      const answer = await rl.question(question);
      return answer.trim();
    } finally {
      rl.close();
    }
  }

  return new Promise((resolve, reject) => {
    stdout.write(question);
    let value = '';
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    };

    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdout.write('\n');
          cleanup();
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdout.write('\n');
          cleanup();
          reject(new Error('Cancelled by user'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
          }
          continue;
        }
        value += ch;
      }
    };

    stdin.on('data', onData);
  });
}

export async function createSuperAdmin(input: {
  email: string;
  name: string;
  password: string;
}) {
  const email = emailSchema.parse(input.email);
  const name = nameSchema.parse(input.name);
  const password = passwordSchema.parse(input.password);

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    throw new Error(`A user with email "${email}" already exists`);
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      businessId: null,
      email,
      passwordHash,
      name,
      role: 'SUPER_ADMIN',
      roles: ['SUPER_ADMIN'],
      active: true,
      mustChangePassword: false,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true,
    },
  });

  return user;
}

async function main() {
  const rl = createInterface({ input: stdin, output: stdout });
  let email = '';
  let name = '';
  try {
    email = (await rl.question('Super Admin email: ')).trim();
    name = (await rl.question('Super Admin full name: ')).trim();
  } finally {
    rl.close();
  }

  const password = await promptHidden('Super Admin password (min 12 chars, A-Z, a-z, 0-9): ');
  const confirm = await promptHidden('Confirm password: ');
  if (password !== confirm) {
    throw new Error('Passwords do not match');
  }

  const created = await createSuperAdmin({ email, name, password });
  console.log(`Created SUPER_ADMIN: ${created.email} (id: ${created.id})`);
}

if (require.main === module) {
  main()
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
      await pool.end();
    });
}
