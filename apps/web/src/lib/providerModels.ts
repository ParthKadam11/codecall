/** Curated model / voice catalogs for the settings form. */

export type SelectOption = { value: string; label: string };

export const LLM_PROVIDER_OPTIONS: SelectOption[] = [
  { value: "groq", label: "Groq" },
  { value: "openai", label: "OpenAI" },
  { value: "openai_compatible", label: "OpenAI-compatible" },
  { value: "sarvam", label: "Sarvam" },
];

export const STT_PROVIDER_OPTIONS: SelectOption[] = [
  { value: "auto", label: "Auto" },
  { value: "deepgram", label: "Deepgram" },
  { value: "openai", label: "OpenAI Whisper" },
  { value: "sarvam", label: "Sarvam" },
  { value: "whisper_http", label: "Whisper HTTP" },
];

export const TTS_PROVIDER_OPTIONS: SelectOption[] = [
  { value: "auto", label: "Auto" },
  { value: "cartesia", label: "Cartesia" },
  { value: "openai", label: "OpenAI TTS" },
  { value: "sarvam", label: "Sarvam" },
  { value: "piper_http", label: "Piper HTTP" },
];

const GROQ_LLM_MODELS: SelectOption[] = [
  { value: "qwen/qwen3.8-27b", label: "Qwen3.8 27B" },
  { value: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" },
  { value: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant" },
  { value: "openai/gpt-oss-120b", label: "GPT-OSS 120B" },
  { value: "mixtral-8x7b-32768", label: "Mixtral 8x7B" },
  { value: "gemma2-9b-it", label: "Gemma 2 9B" },
];

const OPENAI_LLM_MODELS: SelectOption[] = [
  { value: "gpt-4o-mini", label: "GPT-4o mini" },
  { value: "gpt-4o", label: "GPT-4o" },
  { value: "gpt-4.1-mini", label: "GPT-4.1 mini" },
  { value: "gpt-4.1", label: "GPT-4.1" },
  { value: "o4-mini", label: "o4-mini" },
];

const COMPAT_LLM_MODELS: SelectOption[] = [
  { value: "llama3.2", label: "llama3.2 (Ollama)" },
  { value: "llama3.1", label: "llama3.1 (Ollama)" },
  { value: "qwen2.5", label: "qwen2.5 (Ollama)" },
  { value: "mistral", label: "mistral (Ollama)" },
  { value: "gpt-4o-mini", label: "gpt-4o-mini (OpenRouter / proxy)" },
  { value: "openai/gpt-4o-mini", label: "openai/gpt-4o-mini" },
];

const SARVAM_LLM_MODELS: SelectOption[] = [
  { value: "sarvam-105b-conversations", label: "Sarvam 105B Conversations" },
];

export function llmModelsForProvider(provider: string): SelectOption[] {
  switch (provider) {
    case "groq":
      return GROQ_LLM_MODELS;
    case "openai":
      return OPENAI_LLM_MODELS;
    case "openai_compatible":
      return COMPAT_LLM_MODELS;
    case "sarvam":
      return SARVAM_LLM_MODELS;
    default:
      return GROQ_LLM_MODELS;
  }
}

export function defaultLlmModel(provider: string): string {
  return llmModelsForProvider(provider)[0]?.value ?? "";
}

export const CARTESIA_MODELS: SelectOption[] = [
  { value: "sonic-latest", label: "sonic-latest" },
  { value: "sonic-2", label: "sonic-2" },
  { value: "sonic-turbo", label: "sonic-turbo" },
];

export const OPENAI_TTS_MODELS: SelectOption[] = [
  { value: "tts-1", label: "tts-1" },
  { value: "tts-1-hd", label: "tts-1-hd" },
  { value: "gpt-4o-mini-tts", label: "gpt-4o-mini-tts" },
];

export const OPENAI_TTS_VOICES: SelectOption[] = [
  { value: "alloy", label: "alloy" },
  { value: "ash", label: "ash" },
  { value: "ballad", label: "ballad" },
  { value: "coral", label: "coral" },
  { value: "echo", label: "echo" },
  { value: "fable", label: "fable" },
  { value: "nova", label: "nova" },
  { value: "onyx", label: "onyx" },
  { value: "sage", label: "sage" },
  { value: "shimmer", label: "shimmer" },
];

export const SARVAM_STT_MODELS: SelectOption[] = [
  { value: "saaras:v4", label: "saaras:v4" },
  { value: "saaras:v3", label: "saaras:v3" },
  { value: "saaras:v2", label: "saaras:v2" },
];

export const SARVAM_TTS_MODELS: SelectOption[] = [
  { value: "bulbul:v4-flash", label: "bulbul:v4-flash" },
  { value: "bulbul:v3", label: "bulbul:v3" },
];

export const SARVAM_TTS_SPEAKERS: SelectOption[] = [
  { value: "simran_en_customer", label: "simran_en_customer" },
  { value: "anushka", label: "anushka" },
  { value: "abhilash", label: "abhilash" },
  { value: "manisha", label: "manisha" },
  { value: "vidya", label: "vidya" },
  { value: "arya", label: "arya" },
];

export const SARVAM_LANGUAGES: SelectOption[] = [
  { value: "en-IN", label: "English (India)" },
  { value: "hi-IN", label: "Hindi" },
  { value: "bn-IN", label: "Bengali" },
  { value: "ta-IN", label: "Tamil" },
  { value: "te-IN", label: "Telugu" },
  { value: "kn-IN", label: "Kannada" },
  { value: "ml-IN", label: "Malayalam" },
  { value: "mr-IN", label: "Marathi" },
  { value: "gu-IN", label: "Gujarati" },
];

/** Keep a current custom value visible in the select. */
export function withCurrentOption(
  options: SelectOption[],
  current: string | undefined,
): SelectOption[] {
  const v = (current ?? "").trim();
  if (!v) return options;
  if (options.some((o) => o.value === v)) return options;
  return [{ value: v, label: `${v} (current)` }, ...options];
}
