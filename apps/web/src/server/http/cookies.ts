import { env } from "../env";

export const SESSION_COOKIE = "sw_session";
const MAX_AGE = 60 * 60 * 24 * 30;

const flags = (maxAge: number) =>
  `HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${env().APP_ORIGIN.startsWith("https://") ? "; Secure" : ""}`;

/** Set-Cookie header values. */
export const sessionCookie = (token: string) =>
  `${SESSION_COOKIE}=${token}; ${flags(MAX_AGE)}`;
export const clearSessionCookie = () => `${SESSION_COOKIE}=; ${flags(0)}`;

export function readCookie(header: string | null, name: string): string | null {
  for (const part of header?.split(";") ?? []) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name)
      return part.slice(i + 1).trim();
  }
  return null;
}
