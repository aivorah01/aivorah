// The panel shows plain text, so the AI's Markdown marks are taken off ("**Name**" -> "Name", "- x" -> "• x").
export const plainText = (text: string) => String(text)
  .replace(/\\([*_#`~|>-])/g, '$1')
  .replace(/^\s*[-*]\s+/gm, '• ')
  .replace(/^#{1,6}\s+/gm, '')
  .replace(/\*\*(.+?)\*\*/g, '$1')
  .replace(/(^|[^\w*])\*([^*\n]+)\*(?![\w*])/g, '$1$2')
  .replace(/^\s*[-|:\s]{4,}$/gm, '')
  .replace(/`/g, '');
