import type { ChatMessageRow } from '../types/database';

export interface EditResendPlan {
  staleMessageIds: string[];
  priorHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
}

/**
 * Given the ordered conversation messages and the user message being edited,
 * compute which messages (the edited message + all subsequent turns) are stale
 * and extract up to 6 prior turns for follow-up context.
 */
export function buildEditResendPlan(
  messages: ChatMessageRow[],
  editingMessageId: string,
): EditResendPlan {
  const idx = messages.findIndex((m) => m.id === editingMessageId);
  if (idx < 0) {
    return {
      staleMessageIds: [],
      priorHistory: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
    };
  }

  return {
    staleMessageIds: messages.slice(idx).map((m) => m.id),
    priorHistory: messages
      .slice(Math.max(0, idx - 6), idx)
      .map((m) => ({ role: m.role, content: m.content })),
  };
}

/**
 * Copy a plain-text user prompt to the clipboard with textarea fallback.
 */
export async function copyUserPromptToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  if (!ok) {
    throw new Error('Clipboard write failed.');
  }
}
