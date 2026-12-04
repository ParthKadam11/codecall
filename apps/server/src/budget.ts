import { env } from "./config.js";

type DayKey = string;

function todayKey(): DayKey {
  return new Date().toISOString().slice(0, 10);
}

//In-memory daily spend counters. Enough for a single VPS process Reset on restart
 
class BudgetLedger {
  private voiceUsd = new Map<DayKey, number>();
  private llmUsd = new Map<DayKey, number>();
  private activeVoiceSessions = 0;

  private get(map: Map<DayKey, number>): number {
    return map.get(todayKey()) ?? 0;
  }

  private add(map: Map<DayKey, number>, amount: number): void {
    const k = todayKey();
    map.set(k, (map.get(k) ?? 0) + amount);
  }

  canStartVoice(): { ok: true } | { ok: false; reason: string } {
    if (this.activeVoiceSessions >= env.maxConcurrentVoiceSessions) {
      return {
        ok: false,
        reason: `Voice slots full (${env.maxConcurrentVoiceSessions}). Continuing in text.`,
      };
    }
    if (!this.canContinueVoice()) {
      return {
        ok: false,
        reason: "Daily voice budget reached. Continuing in text.",
      };
    }
    return { ok: true };
  }

  /** Mid-call check: daily voice spend still under budget (slot already held). */
  canContinueVoice(): boolean {
    return this.get(this.voiceUsd) < env.voiceDailyBudgetUsd;
  }

  canUseLlm(estimatedUsd = 0.002): boolean {
    return this.get(this.llmUsd) + estimatedUsd <= env.llmDailyBudgetUsd;
  }

  acquireVoiceSlot(): void {
    this.activeVoiceSessions += 1;
  }

  releaseVoiceSlot(): void {
    this.activeVoiceSessions = Math.max(0, this.activeVoiceSessions - 1);
  }

  recordVoiceSpend(usd: number): void {
    this.add(this.voiceUsd, usd);
  }

  recordLlmSpend(usd: number): void {
    this.add(this.llmUsd, usd);
  }

  snapshot() {
    return {
      voiceUsdToday: this.get(this.voiceUsd),
      llmUsdToday: this.get(this.llmUsd),
      voiceBudgetUsd: env.voiceDailyBudgetUsd,
      llmBudgetUsd: env.llmDailyBudgetUsd,
      activeVoiceSessions: this.activeVoiceSessions,
      maxVoiceSessions: env.maxConcurrentVoiceSessions,
    };
  }
}

export const budget = new BudgetLedger();
