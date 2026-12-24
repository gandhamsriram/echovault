export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Extract a 1-indexed page or slide number from a chunk's location_ref metadata
 * (e.g. "Slide 13" -> 13, "Page 4" -> 4, "Slide 2-3" -> 2). Never hardcoded.
 */
export function parseLocationPage(locationRef: string | null | undefined): number | null {
  if (!locationRef) return null;
  const match = /\b(?:slide|page|p\.?|s\.?)\s*(\d+)\b/i.exec(locationRef);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

/**
 * Extract a worksheet name from a chunk's location_ref metadata
 * (e.g. "Sheet: Q4 Revenue" -> "Q4 Revenue").
 */
export function parseLocationSheet(locationRef: string | null | undefined): string | null {
  if (!locationRef) return null;
  const match = /^sheet\s*:\s*(.+)$/i.exec(locationRef.trim());
  if (!match) return null;
  const name = match[1].trim();
  return name.length > 0 ? name : null;
}

/**
 * Build a Memory Vault deep-link URL that opens the exact memory and, when
 * reliable location metadata is present, jumps directly to that slide, page, or sheet.
 */
export function buildVaultCitationUrl(
  memoryId: string,
  locationRef?: string | null,
): string {
  const params = new URLSearchParams({ memory: memoryId });
  const page = parseLocationPage(locationRef);
  if (page !== null) {
    params.set('page', String(page));
  }
  const sheet = parseLocationSheet(locationRef);
  if (sheet) {
    params.set('sheet', sheet);
  }
  return `/vault?${params.toString()}`;
}
