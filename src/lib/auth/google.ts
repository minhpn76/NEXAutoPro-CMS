import { OAuth2Client } from "google-auth-library";
import { ApiError } from "../http";

const client = new OAuth2Client();

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

/** Checks the app's Google ID token (signature, issuer, audience = our Web client id). */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
  const audience = process.env.GOOGLE_WEB_CLIENT_ID;
  if (!audience) throw new ApiError("google_not_configured", 503);
  try {
    const payload = (await client.verifyIdToken({ idToken, audience })).getPayload();
    if (!payload?.sub || !payload.email) throw new Error("no subject");
    return { sub: payload.sub, email: payload.email, emailVerified: payload.email_verified === true, name: payload.name };
  } catch {
    throw new ApiError("google_rejected", 401);
  }
}

