import type {
  SttHandlers,
  SttLiveSession,
  SttProvider,
  TtsHandlers,
  TtsProvider,
} from "./types.js";

/**
 * Server placeholder for browser Web Speech lite.
 * Real STT/TTS run in the client (`apps/web/src/lib/browserLite.ts`).
 */
export class BrowserLiteSttProvider implements SttProvider {
  readonly name = "browser-lite";

  async connect(handlers: SttHandlers): Promise<SttLiveSession> {
    handlers.onOpen?.();
    return {
      sendPcm16() {},
      close() {},
    };
  }
}

export class BrowserLiteTtsProvider implements TtsProvider {
  readonly name = "browser-lite";

  async synthesize(
    text: string,
    handlers: TtsHandlers,
    _signal?: AbortSignal,
  ): Promise<void> {
    void text;
    handlers.onDone();
  }
}
