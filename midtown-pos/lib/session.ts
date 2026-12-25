import { SignJWT, jwtVerify } from "jose";
import { authSecret } from "./env";

export const SESSION_COOKIE = "mt_session";
export const BRANCH_COOKIE = "mt_branch";
export const SESSION_DAYS = 7;

export type SessionClaims = { uid: number; ph: string };

export async function signSession(uid: number, ph: string) {
  return new SignJWT({ uid, ph })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(authSecret());
}

export async function verifySession(token?: string | null): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    if (typeof payload.uid !== "number" || typeof payload.ph !== "string") return null;
    return { uid: payload.uid, ph: payload.ph };
  } catch {
    return null;
  }
}
