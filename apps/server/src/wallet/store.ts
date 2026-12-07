import { randomUUID } from "node:crypto";
import {
  SECRET_SETTING_KEYS,
  type SecretSettingKey,
  type SettingsUpdate,
} from "@codecall/shared";
import { usersDb } from "../db/users.js";
import type { SessionVault } from "../providers/providerEnv.js";
import { maskSecret } from "../providers/providerEnv.js";
import { decryptSecret, encryptSecret } from "./crypto.js";

const VALUE_KEYS = [
  "llmProvider",
  "llmModel",
  "llmBaseUrl",
  "sttProvider",
  "ttsProvider",
  "cartesiaVoiceId",
  "cartesiaModel",
  "openaiBaseUrl",
  "openaiTtsModel",
  "openaiTtsVoice",
  "sarvamBaseUrl",
  "sarvamLlmModel",
  "sarvamSttModel",
  "sarvamTtsModel",
  "sarvamTtsSpeaker",
  "sarvamLanguageCode",
  "elevenLabsVoiceId",
  "elevenLabsModelId",
  "whisperUrl",
  "piperUrl",
] as const;

export type WalletUser = {
  id: string;
  email: string;
  name: string;
  picture: string;
};

export function upsertGoogleUser(profile: {
  sub: string;
  email: string;
  name: string;
  picture: string;
}): WalletUser {
  const db = usersDb();
  const now = Date.now();
  const existing = db
    .prepare("SELECT id, email, name, picture FROM users WHERE google_sub = ?")
    .get(profile.sub) as
    | { id: string; email: string; name: string; picture: string }
    | undefined;

  if (existing) {
    db.prepare(
      `UPDATE users SET email = ?, name = ?, picture = ?, updated_at = ? WHERE id = ?`,
    ).run(profile.email, profile.name, profile.picture, now, existing.id);
    return {
      id: existing.id,
      email: profile.email,
      name: profile.name,
      picture: profile.picture,
    };
  }

  const id = randomUUID();
  db.prepare(
    `INSERT INTO users (id, google_sub, email, name, picture, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, profile.sub, profile.email, profile.name, profile.picture, now, now);
  return {
    id,
    email: profile.email,
    name: profile.name,
    picture: profile.picture,
  };
}

export function getUserById(id: string): WalletUser | null {
  const row = usersDb()
    .prepare("SELECT id, email, name, picture FROM users WHERE id = ?")
    .get(id) as
    | { id: string; email: string; name: string; picture: string }
    | undefined;
  return row ?? null;
}

export function loadWalletSecrets(
  userId: string,
): Partial<Record<SecretSettingKey, string>> {
  const rows = usersDb()
    .prepare(
      `SELECT key, ciphertext, iv, tag FROM wallet_secrets WHERE user_id = ?`,
    )
    .all(userId) as Array<{
    key: string;
    ciphertext: string;
    iv: string;
    tag: string;
  }>;
  const out: Partial<Record<SecretSettingKey, string>> = {};
  for (const row of rows) {
    if (!(SECRET_SETTING_KEYS as readonly string[]).includes(row.key)) continue;
    try {
      out[row.key as SecretSettingKey] = decryptSecret(row);
    } catch {
      /* skip corrupt rows */
    }
  }
  return out;
}

export function loadWalletValues(
  userId: string,
): Partial<Record<(typeof VALUE_KEYS)[number], string>> {
  const rows = usersDb()
    .prepare(`SELECT key, value FROM wallet_values WHERE user_id = ?`)
    .all(userId) as Array<{ key: string; value: string }>;
  const out: Partial<Record<(typeof VALUE_KEYS)[number], string>> = {};
  for (const row of rows) {
    if (!(VALUE_KEYS as readonly string[]).includes(row.key)) continue;
    out[row.key as (typeof VALUE_KEYS)[number]] = row.value;
  }
  return out;
}

export function applyWalletToVault(userId: string, vault: SessionVault): void {
  const secrets = loadWalletSecrets(userId);
  const values = loadWalletValues(userId);
  for (const [k, v] of Object.entries(secrets)) {
    const trimmed = (v ?? "").trim();
    if (trimmed) vault.secrets[k as SecretSettingKey] = trimmed;
  }
  for (const [k, v] of Object.entries(values)) {
    if (v !== undefined) {
      const trimmed = String(v).trim();
      if (trimmed) (vault.values as Record<string, string>)[k] = trimmed;
    }
  }
}

export function walletView(userId: string) {
  const secrets = loadWalletSecrets(userId);
  const values = loadWalletValues(userId);
  const masked = Object.fromEntries(
    SECRET_SETTING_KEYS.map((k) => [k, maskSecret(secrets[k] ?? "")]),
  ) as Record<SecretSettingKey, { set: boolean; hint?: string }>;

  return {
    secrets: masked,
    values,
    ready: {
      llm: Boolean(
        secrets.groqApiKey ||
          secrets.openaiApiKey ||
          secrets.llmApiKey ||
          secrets.anthropicApiKey ||
          secrets.geminiApiKey ||
          secrets.sarvamApiKey ||
          values.llmBaseUrl ||
          values.llmProvider === "ollama",
      ),
      voice: Boolean(
        (secrets.deepgramApiKey ||
          secrets.openaiApiKey ||
          secrets.llmApiKey ||
          secrets.assemblyAiApiKey ||
          secrets.sarvamApiKey ||
          values.whisperUrl) &&
          (secrets.cartesiaApiKey ||
            secrets.openaiApiKey ||
            secrets.llmApiKey ||
            secrets.elevenLabsApiKey ||
            secrets.sarvamApiKey ||
            values.piperUrl),
      ),
    },
  };
}

export function updateWallet(userId: string, patch: SettingsUpdate): void {
  const db = usersDb();
  const now = Date.now();
  const upsertSecret = db.prepare(
    `INSERT INTO wallet_secrets (user_id, key, ciphertext, iv, tag, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, key) DO UPDATE SET
       ciphertext = excluded.ciphertext,
       iv = excluded.iv,
       tag = excluded.tag,
       updated_at = excluded.updated_at`,
  );
  const deleteSecret = db.prepare(
    `DELETE FROM wallet_secrets WHERE user_id = ? AND key = ?`,
  );
  const upsertValue = db.prepare(
    `INSERT INTO wallet_values (user_id, key, value, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, key) DO UPDATE SET
       value = excluded.value,
       updated_at = excluded.updated_at`,
  );
  const deleteValue = db.prepare(
    `DELETE FROM wallet_values WHERE user_id = ? AND key = ?`,
  );

  db.exec("BEGIN");
  try {
    for (const key of SECRET_SETTING_KEYS) {
      const v = patch[key];
      if (v === undefined) continue;
      const trimmed = v.trim();
      if (trimmed === "") {
        deleteSecret.run(userId, key);
      } else {
        const enc = encryptSecret(trimmed);
        upsertSecret.run(userId, key, enc.ciphertext, enc.iv, enc.tag, now);
      }
    }
    for (const key of VALUE_KEYS) {
      const v = patch[key];
      if (v === undefined) continue;
      const trimmed = String(v).trim();
      if (trimmed === "") {
        deleteValue.run(userId, key);
      } else {
        upsertValue.run(userId, key, trimmed, now);
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
