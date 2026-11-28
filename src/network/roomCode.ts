/**
 * Room code generation, normalization, validation, and invite URL helpers.
 */

const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return arr;
}

export function generateRoomCode(length = 6): string {
  const bytes = randomBytes(length);
  let code = '';
  for (const b of bytes) {
    code += CHARSET[b % CHARSET.length];
  }
  return code;
}

export function generateSessionToken(): string {
  const bytes = randomBytes(16);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Case-insensitive and whitespace-tolerant normalization. */
export function normaliseRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '').slice(0, 10);
}

/** Validates 4–10 alphanumeric room codes (e.g. KMIT42 or MONO4821). */
export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{4,10}$/.test(normaliseRoomCode(code));
}

export function buildInviteUrl(roomCode: string, originOverride?: string): string {
  const base = originOverride || (typeof window !== 'undefined' ? window.location.href : 'http://localhost:3000/');
  const url = new URL(base);
  url.searchParams.set('room', normaliseRoomCode(roomCode));
  url.searchParams.delete('autostart');
  return url.toString();
}

export function getRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = new URLSearchParams(window.location.search).get('room');
    if (!raw) return null;
    const norm = normaliseRoomCode(raw);
    return isValidRoomCode(norm) ? norm : null;
  } catch {
    return null;
  }
}

export function pushRoomCodeToUrl(roomCode: string): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.set('room', normaliseRoomCode(roomCode));
  window.history.replaceState({}, '', url.toString());
}

export function clearRoomCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.delete('room');
  window.history.replaceState({}, '', url.toString());
}
