import crypto from "crypto";

const SECRET = () => {
  const s = process.env.APP_SECRET || process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("APP_SECRET is not set");
  return s;
};

interface TokenPayload {
  [key: string]: unknown;
  exp: number;
}

export function createSignedToken(data: Record<string, unknown>, ttlSeconds = 600): string {
  const payload: TokenPayload = { ...data, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", SECRET())
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${signature}`;
}

export function verifySignedToken<T = Record<string, unknown>>(token: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, signature] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SECRET())
    .update(payloadB64)
    .digest("base64url");

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString()) as TokenPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload as unknown as T;
  } catch {
    return null;
  }
}

export function createSignedValue(value: string): string {
  const signature = crypto
    .createHmac("sha256", SECRET())
    .update(value)
    .digest("base64url");
  return `${value}.${signature}`;
}

export function verifySignedValue(signed: string): string | null {
  const lastDot = signed.lastIndexOf(".");
  if (lastDot === -1) return null;

  const value = signed.slice(0, lastDot);
  const signature = signed.slice(lastDot + 1);

  const expectedSig = crypto
    .createHmac("sha256", SECRET())
    .update(value)
    .digest("base64url");

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
    return null;
  }

  return value;
}
