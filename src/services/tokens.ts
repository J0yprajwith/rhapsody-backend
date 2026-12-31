import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { config } from "../config.js";

export type Identity = {
  uid: string;
  email: string;
  name: string;
  photo: string;
};

const GOOGLE_KEYS = new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
);

/**
 * Checks a Firebase ID token: signed by Google, issued for this project, and
 * not expired. No service account is needed, only the project id.
 */
export const createTokenVerifier = (
  projectId: string,
  keys: JWTVerifyGetKey = createRemoteJWKSet(GOOGLE_KEYS)
) => {
  return async (token: string): Promise<Identity> => {
    if (!projectId) throw new Error("FIREBASE_PROJECT_ID is not set");

    const { payload } = await jwtVerify(token, keys, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
    });

    if (!payload.sub) throw new Error("Token has no user id");

    return {
      uid: payload.sub,
      email: String(payload.email ?? ""),
      name: String(payload.name ?? ""),
      photo: String(payload.picture ?? ""),
    };
  };
};

export const verifyFirebaseToken = createTokenVerifier(
  config.firebaseProjectId
);
