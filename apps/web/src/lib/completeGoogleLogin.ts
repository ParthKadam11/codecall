import { loginWithGoogleCredential } from "./auth";
import {
  clearSessionSecrets,
  getSessionCredentialDraft,
  saveSessionCredentialDraft,
} from "./sessionCredentials";
import { saveWallet } from "./walletApi";

/** Verify Google JWT, open session, migrate any local draft into the wallet. */
export async function completeGoogleLogin(credential: string) {
  const user = await loginWithGoogleCredential(credential);
  const draft = getSessionCredentialDraft();
  const patch = {
    ...draft.secrets,
    ...draft.values,
  };
  if (Object.keys(patch).length) {
    try {
      await saveWallet(patch);
      clearSessionSecrets();
      if (Object.keys(draft.values).length) {
        saveSessionCredentialDraft({ ...draft.values });
      }
    } catch {
      /* wallet migrate is best-effort */
    }
  }
  return user;
}
