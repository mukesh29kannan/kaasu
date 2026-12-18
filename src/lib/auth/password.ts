import { hash, verify } from '@node-rs/argon2';

/**
 * Argon2id configuration following OWASP password storage recommendations.
 * Algorithm value 2 corresponds to Argon2id in @node-rs/argon2.
 */
const ARGON2_OPTIONS = {
  algorithm: 2 as const,
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}
