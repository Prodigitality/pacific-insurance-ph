/** Reading-only whitespace cleanup. Stored message text and original Gmail evidence stay unchanged. */
export function formatInboxBodyText(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\n(?:[ \t\u00a0]*\n){2,}/g, "\n\n");
}
