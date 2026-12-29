import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import type { Request } from "express";

// The web client ID is public. No OAuth client secret or refresh token is needed.
export const googleClientId =
  "1026543546617-ero9t1cvjpg7avcdiqic1jutq24bic55.apps.googleusercontent.com";
const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
export const googleCookie = "momentum_google_nonce";
export const challengeOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/api",
};

const identity = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().email().max(254).toLowerCase(),
  email_verified: z.literal(true),
  name: z.string().optional(),
  nonce: z.string(),
  hd: z.string().optional(),
});

export async function verifyGoogle(req: Request, credential: string) {
  const nonce = req.headers.cookie
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(googleCookie + "="))
    ?.slice(googleCookie.length + 1);
  if (!nonce || !req.is("application/json")) return null;
  try {
    const { payload } = await jwtVerify(credential, keys, {
      algorithms: ["RS256"],
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: googleClientId,
      requiredClaims: ["exp", "iat", "sub", "nonce"],
      maxTokenAge: "5m",
    });
    const parsed = identity.safeParse(payload);
    if (!parsed.success || parsed.data.nonce !== nonce) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
