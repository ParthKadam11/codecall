export const CODE_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "list_files",
      description: "List indexed file paths, optionally under a directory prefix.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "Optional directory prefix, e.g. source/",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search",
      description: "Search file contents for a string; returns path, line, snippet.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read a line range from an indexed file (max 200 lines).",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string" },
          startLine: { type: "integer" },
          endLine: { type: "integer" },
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
        "Find likely definition lines for a symbol name via search heuristics.",
      parameters: {
        type: "object",
        properties: {
          symbol: { type: "string" },
        },
        required: ["symbol"],
      },
    },
  },
] as const;
