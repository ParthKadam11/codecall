import { env } from "../config.js";
import { OpenAiCompatibleLlmProvider } from "./openaiCompatible.js";

/** Groq via its OpenAI-compatible Chat Completions API. */
export class GroqLlmProvider extends OpenAiCompatibleLlmProvider {
  constructor(apiKey: string, model: string = env.llmModel) {
    super({
      name: "groq",
      baseUrl: "https://api.groq.com/openai/v1",
      apiKey,
      model,
    });
  }
}
