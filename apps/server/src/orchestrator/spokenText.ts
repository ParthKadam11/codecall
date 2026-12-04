/** Strip markdown / dash clutter so voice and chat stay speakable. */
export function sanitizeSpokenReply(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+•–—]\s+/gm, "")
    .replace(/[*_~]+/g, "")
    .replace(/\s*[—–―−]+\s*/g, ", ")
    .replace(/\s+-{2,}\s+/g, ", ")
    .replace(/(\w)\s+-\s+(\w)/g, "$1, $2")
    .replace(/\s+-\s+/g, ", ")
    .replace(/,\s*,+/g, ",")
    .replace(/\s{2,}/g, " ")
    .replace(/^[,.\s]+|[,.\s]+$/g, "")
    .trim();
}
