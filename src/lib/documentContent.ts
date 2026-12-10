import type { TipTapDocument, TipTapNode } from '../types/workspace';

/**
 * Converts plain text lines into a TipTap/ProseMirror-compatible JSON document
 * so existing rows upgrade seamlessly when TipTap + Yjs is mounted.
 */
export function plainTextToTipTapDoc(rawText: string): TipTapDocument {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  const content: TipTapNode[] = lines.map((line) => {
    if (!line.length) {
      return { type: 'paragraph' };
    }
    return {
      type: 'paragraph',
      content: [{ type: 'text', text: line }],
    };
  });

  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  };
}

function extractNodeText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const typed = node as TipTapNode;
  if (typed.type === 'text' && typeof typed.text === 'string') {
    return typed.text;
  }
  if (typed.type === 'hardBreak') {
    return '\n';
  }
  if (Array.isArray(typed.content)) {
    return typed.content.map(extractNodeText).join('');
  }
  return '';
}

/**
 * Reads either raw text, JSON-encoded string, or TipTap/ProseMirror JSONB object
 * from the `documents.content` column into an editable plain text representation.
 */
export function documentContentToPlainText(content: unknown): string {
  if (content === null || content === undefined) return '';

  if (typeof content === 'string') {
    const trimmed = content.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        return documentContentToPlainText(parsed);
      } catch {
        return content;
      }
    }
    return content;
  }

  if (typeof content === 'object') {
    const record = content as Record<string, unknown>;
    if (record.type === 'doc' && Array.isArray(record.content)) {
      return record.content.map(extractNodeText).join('\n');
    }
    if (typeof record.text === 'string') {
      return record.text;
    }
    if (typeof record.markdown === 'string') {
      return record.markdown;
    }
    try {
      return JSON.stringify(content, null, 2);
    } catch {
      return '';
    }
  }

  return String(content);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
