import { KMIT_BACKGROUND_PATH } from '../kmit/kmitImageAssets';
import { KMIT_THEME_META } from '../kmit/kmitTheme';
import { IPL_BACKGROUND_PATH, IPL_THEME_META } from '../ipl/iplTheme';
import type { MapId } from '../engine/types';
import type { MapThemeEntry } from './types';

export const FALLBACK_IMAGE_PATH = '/assets/themes/common/fallback.jpg';

export const MAP_THEMES: Record<MapId, MapThemeEntry> = {
  metros: {
    mapId: 'metros',
    tagline: 'Iconic Capitals & Global Skylines',
    geoRegion: 'Global · 22 World Cities',
    description:
      'Build your empire across famous international metropolises from Cairo and Paris to Tokyo, New York, and Dubai.',
    backgroundPath: '/assets/themes/maps/metros-bg.jpg',
    thumbnailPath: '/assets/themes/maps/metros-bg.jpg',
    featuredLandmarkTileIds: [24, 34, 37, 39],
    backdropTint: 'rgba(246, 245, 241, 0.72)',
    badgeBg: '#2563EB',
  },
  india: {
    mapId: 'india',
    tagline: 'Heritage Wonders to Modern Tech Corridors',
    geoRegion: 'India · 22 Cities & Bullet Corridor',
    description:
      'Journey from ancient ghats of Varanasi and Jaipur palaces to Bengaluru, Hyderabad, Delhi, and Mumbai financial hubs.',
    backgroundPath: '/assets/themes/maps/india-bg.jpg',
    thumbnailPath: '/assets/themes/maps/india-bg.jpg',
    featuredLandmarkTileIds: [11, 31, 37, 39],
    backdropTint: 'rgba(248, 243, 236, 0.72)',
    badgeBg: '#EA580C',
  },
  neotokyo: {
    mapId: 'neotokyo',
    tagline: 'Neon Megacity & High-Tech Tokyo Sectors',
    geoRegion: 'Tokyo · Cyberpunk Metro Grid',
    description:
      'High-speed Maglev corridors, illuminated Shinjuku alleys, Skytree spires, and Hack Nodes across future Neo-Tokyo.',
    backgroundPath: '/assets/themes/maps/neotokyo-bg.jpg',
    thumbnailPath: '/assets/themes/maps/neotokyo-bg.jpg',
    featuredLandmarkTileIds: [7, 21, 25, 31],
    backdropTint: 'rgba(15, 23, 42, 0.56)',
    badgeBg: '#06B6D4',
  },
  island: {
    mapId: 'island',
    tagline: 'Turquoise Lagoons, Coral Bays & Island Resorts',
    geoRegion: 'Tropical Archipelago · 20 Coastal Zones',
    description:
      'Develop tide pools, coral dive centers, volcanic ridges, yacht harbors, and overwater atoll resorts connected by ferries.',
    backgroundPath: '/assets/themes/maps/island-bg.jpg',
    thumbnailPath: '/assets/themes/maps/island-bg.jpg',
    featuredLandmarkTileIds: [5, 19, 24, 34],
    backdropTint: 'rgba(236, 250, 254, 0.68)',
    badgeBg: '#0284C7',
  },
  'kmitians-only': {
    mapId: 'kmitians-only',
    tagline: KMIT_THEME_META.tagline,
    geoRegion: KMIT_THEME_META.geoRegion,
    description: KMIT_THEME_META.description,
    backgroundPath: KMIT_BACKGROUND_PATH,
    thumbnailPath: KMIT_BACKGROUND_PATH,
    featuredLandmarkTileIds: [3, 16, 26, 37],
    backdropTint: 'rgba(245, 240, 252, 0.72)',
    badgeBg: KMIT_THEME_META.chaosBadgeBg,
  },
  'ipl-cricket-universe': {
    mapId: 'ipl-cricket-universe',
    tagline: IPL_THEME_META.tagline,
    geoRegion: IPL_THEME_META.geoRegion,
    description: IPL_THEME_META.description,
    backgroundPath: IPL_BACKGROUND_PATH,
    thumbnailPath: IPL_BACKGROUND_PATH,
    featuredLandmarkTileIds: [18, 21, 31, 32],
    backdropTint: 'rgba(240, 249, 244, 0.74)',
    badgeBg: IPL_THEME_META.badgeBg,
  },
};
