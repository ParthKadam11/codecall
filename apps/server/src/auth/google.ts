import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config.js";

const googleJwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);

export type GoogleProfile = {
  sub: string;
  email: string;
  name: string;
  picture: string;
};

export function googleAuthConfigured(): boolean {
  return Boolean(env.googleClientId);
}

export async function verifyGoogleIdToken(
  idToken: string,
): Promise<GoogleProfile> {
  if (!env.googleClientId) {
    throw new Error("Google sign-in is not configured on this server.");
  }
  const { payload } = await jwtVerify(idToken, googleJwks, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: env.googleClientId,
  });
  const sub = typeof payload.sub === "string" ? payload.sub : "";
  const email = typeof payload.email === "string" ? payload.email : "";
  if (!sub || !email) {
    throw new Error("Google token missing subject or email.");
  }
  if (payload.email_verified === false) {
    throw new Error("Google email is not verified.");
  }
  return {
    sub,
    email,
    name: typeof payload.name === "string" ? payload.name : email,
    picture: typeof payload.picture === "string" ? payload.picture : "",
  };
}
