/**
 * Computes WCAG-friendly foreground contrast color ('#FFFFFF' or '#1C1917')
 * for any hex color band so property names and group badges never blend
 * into light or bright property colors (e.g. yellow, sky blue, amber).
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  return null;
}

export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.5;
  const transform = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * transform(rgb.r) + 0.7152 * transform(rgb.g) + 0.0722 * transform(rgb.b);
}

export function getContrastTextColor(hex: string): '#FFFFFF' | '#1C1917' {
  const luminance = getRelativeLuminance(hex);
  return luminance > 0.36 ? '#1C1917' : '#FFFFFF';
}

export function getContrastBadgeClasses(hex: string): {
  textColor: '#FFFFFF' | '#1C1917';
  badgeBg: string;
} {
  const textColor = getContrastTextColor(hex);
  return {
    textColor,
    badgeBg: textColor === '#1C1917' ? 'rgba(28, 25, 23, 0.14)' : 'rgba(0, 0, 0, 0.26)',
  };
}
