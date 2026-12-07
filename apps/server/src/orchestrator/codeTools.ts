/**
 * OpenAI-style function tools for repo lookup.
 * Keep schemas strict and descriptions explicit — Groq rejects malformed tool calls
 * with tool_use_failed (e.g. search without `query`).
 */
export const CODE_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "list_files",
      description:
        "List indexed file paths in the repo. Optionally pass a directory prefix.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description:
              "Optional directory prefix such as src/ or apps/server/. Use empty string for the repo root.",
          },
          limit: {
            type: "integer",
            description: "Optional max number of paths to return.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search",
      description:
        "Search file contents for a literal string. Always include a non-empty query string (symbol, function name, or phrase).",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "Required search text, e.g. runTextTurn or ProviderPicker.",
          },
          limit: {
            type: "integer",
            description: "Optional max number of hits to return.",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description:
        "Read a line range from one indexed file (max 200 lines). Always include path.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "Repo-relative file path, e.g. apps/server/src/index.ts",
          },
          startLine: {
            type: "integer",
            description: "1-based start line (default 1)",
          },
          endLine: {
            type: "integer",
            description: "1-based end line inclusive",
          },
        },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_definition",
      description:
        "Find likely definition lines for a symbol. Always include the symbol name.",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string",
            description: "Required symbol name, e.g. resolveProviders",
          },
        },
        required: ["symbol"],
      },
    },
  },
] as const;
