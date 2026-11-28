import type { TokenId } from '../engine/types';

export const KMIT_MAP_ID = 'kmitians-only' as const;

export const KMIT_THEME_META = {
  id: KMIT_MAP_ID,
  badge: 'EXCLUSIVE CAMPUS EDITION',
  title: 'KMITIANS-ONLY',
  subtitle: 'Welcome to the chaos.',
  motto:
    'Welcome to KMIT. Your plans are temporary. Your timetable is fictional. Your luck is questionable. Good luck surviving the board.',
  tagline: 'Narayanguda Campus · Surprise Internals & Pure Chaos',
  geoRegion: 'Narayanguda, Hyderabad · KMIT Campus',
  description:
    'Exclusive campus edition requiring a KMIT roll number. Survive surprise internals, canteen hikes, lab glitches, attendance drops, and chaotic timetable shifts across actual KMIT campus landmarks.',
  accentColor: '#7C3AED',
  chaosBadgeBg: '#5B21B6',
} as const;

export const KMIT_TOKEN_LABELS: Record<TokenId, string> = {
  car: 'Back-Gate Auto',
  hat: 'Graduation Cap',
  ship: 'Attendance Proxy',
  rocket: 'Hackathon Team',
  crown: 'Topper Rank',
  boot: 'Campus Runner',
  thimble: 'Student ID Card',
  robot: 'Lab Terminal',
};

export function getTokenLabelForMap(tokenId: TokenId, mapId?: string, defaultLabel?: string): string {
  if (mapId === KMIT_MAP_ID) {
    return KMIT_TOKEN_LABELS[tokenId] ?? defaultLabel ?? tokenId;
  }
  return defaultLabel ?? tokenId;
}
