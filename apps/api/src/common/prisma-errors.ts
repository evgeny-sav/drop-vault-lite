import { Prisma } from '../generated/prisma/client.js';

/** A unique constraint was violated (Prisma P2002). The caller decides which one by looking at the data again. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
