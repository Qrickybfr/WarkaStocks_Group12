// TEMPORARY: replace with real API calls at backend integration

export const STAFF_PASSWORD_POLICY = {
  length: 8,
  charset: "0123456789",
} as const;

function generateRandomPasswordFromPolicy(): string {
  const { length, charset } = STAFF_PASSWORD_POLICY;
  const charsetLength = charset.length;
  const maxUnbiased = Math.floor(256 / charsetLength) * charsetLength;
  const chars: string[] = [];

  while (chars.length < length) {
    const bytes = new Uint8Array(length * 2);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= maxUnbiased) continue;
      chars.push(charset[byte % charsetLength]);
      if (chars.length === length) break;
    }
  }

  return chars.join("");
}

export async function hashStaffPassword(plain: string): Promise<string> {
  const data = new TextEncoder().encode(plain);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function generateTemporaryStaffPassword(
  previousHash?: string,
): Promise<{ plain: string; hash: string }> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const plain = generateRandomPasswordFromPolicy();
    const hash = await hashStaffPassword(plain);
    if (!previousHash || hash !== previousHash) {
      return { plain, hash };
    }
  }
  const plain = generateRandomPasswordFromPolicy();
  const hash = await hashStaffPassword(plain);
  return { plain, hash };
}

export async function verifyStoredPassword(
  plain: string,
  storedHash?: string,
  storedPlain?: string,
): Promise<boolean> {
  if (storedHash) {
    const candidateHash = await hashStaffPassword(plain);
    return candidateHash === storedHash;
  }
  if (typeof storedPlain === "string") {
    return storedPlain === plain;
  }
  return false;
}

