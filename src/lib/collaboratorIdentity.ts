export const COLLABORATOR_COLORS = [
  '#F59E0B', // Amber
  '#F43F5E', // Coral-Rose
  '#10B981', // Emerald
  '#0EA5E9', // Sky
  '#8B5CF6', // Violet
] as const;

export type CollaboratorColor = (typeof COLLABORATOR_COLORS)[number];

/**
 * Deterministically maps a user ID or email to one of the 5 vibrant collaborator cursor colors.
 */
export function getCollaboratorColor(seed: string): CollaboratorColor {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return COLLABORATOR_COLORS[hash % COLLABORATOR_COLORS.length];
}

/**
 * Derives a crisp, human-friendly display name from an email prefix (e.g. "avdhesh.dwivedi21@gmail.com" -> "Avdhesh").
 */
export function deriveDisplayNameFromEmail(email?: string | null, fallbackName?: string): string {
  if (email && email.includes('@')) {
    const prefix = email.split('@')[0] ?? '';
    const firstToken = prefix.split(/[._+-]+/).find((part) => part.trim().length > 0) ?? prefix;
    const lettersOnly = firstToken.replace(/\d+$/g, '').trim() || firstToken.trim();
    if (lettersOnly.length > 0) {
      return lettersOnly.charAt(0).toUpperCase() + lettersOnly.slice(1).toLowerCase();
    }
  }
  if (fallbackName && fallbackName.trim().length > 0) {
    return fallbackName.trim().split(/\s+/)[0];
  }
  return 'Collaborator';
}

export function makeCollaboratorInitials(name?: string, email?: string): string {
  const cleanName = name?.trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  if (email && email.trim().length > 0) {
    return email.trim().slice(0, 2).toUpperCase();
  }
  return 'BT';
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(245, 158, 11, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(245, 158, 11, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
