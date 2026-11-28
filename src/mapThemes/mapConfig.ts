import type { MapId, Tile } from '../engine/types';
import { KMIT_IMAGE_ATTRIBUTIONS } from '../kmit/kmitAttributions';
import { IPL_IMAGE_ATTRIBUTIONS } from '../ipl/iplAttributions';
import { IMAGE_ATTRIBUTIONS } from './imageAttributions';
import { FALLBACK_IMAGE_PATH, MAP_THEMES } from './mapBackgrounds';
import {
  ALL_MAP_PROPERTY_IMAGE_ENTRIES,
  ALL_PROPERTY_IMAGE_ENTRIES,
  PROPERTY_IMAGES,
} from './propertyImages';
import type { ImageAttribution, MapThemeEntry, PropertyImageEntry } from './types';

export interface ResolvedPropertyVisual {
  title: string;
  locationLabel: string;
  landmarkCaption: string;
  imagePath: string;
  fallbackPath: string;
  objectPosition?: string;
  attribution?: ImageAttribution;
  isFallback: boolean;
}

const preloadedUrls = new Set<string>();

/**
 * Retrieve complete visual theme config (backdrop, description, featured landmarks)
 * for any of the four supported maps.
 */
export function getMapTheme(mapId: MapId): MapThemeEntry {
  return MAP_THEMES[mapId] ?? MAP_THEMES.metros;
}

/**
 * Look up image source & license attribution metadata for any asset path.
 */
export function getImageAttribution(imagePath: string): ImageAttribution | undefined {
  return (
    IMAGE_ATTRIBUTIONS[imagePath] ??
    KMIT_IMAGE_ATTRIBUTIONS[imagePath] ??
    IPL_IMAGE_ATTRIBUTIONS[imagePath]
  );
}

/**
 * Dynamically resolve the unique landmark photograph and geographical label
 * for a map + tile pair, with graceful fallback support for special spaces.
 */
export function getPropertyVisual(mapId: MapId, tile: Tile): ResolvedPropertyVisual {
  const key = `${mapId}:${tile.index}`;
  const entry: PropertyImageEntry | undefined = PROPERTY_IMAGES[key];
  const mapTheme = getMapTheme(mapId);

  if (entry) {
    return {
      title: entry.title,
      locationLabel: entry.locationLabel,
      landmarkCaption: entry.landmarkCaption,
      imagePath: entry.imagePath,
      fallbackPath: FALLBACK_IMAGE_PATH,
      objectPosition: entry.objectPosition,
      attribution: getImageAttribution(entry.imagePath),
      isFallback: false,
    };
  }

  return {
    title: tile.name,
    locationLabel: mapTheme.geoRegion,
    landmarkCaption: `${tile.name} · ${mapTheme.tagline}`,
    imagePath: mapTheme.backgroundPath || FALLBACK_IMAGE_PATH,
    fallbackPath: FALLBACK_IMAGE_PATH,
    attribution: getImageAttribution(mapTheme.backgroundPath || FALLBACK_IMAGE_PATH),
    isFallback: true,
  };
}

/**
 * Return featured landmark property entries for map selection previews.
 */
export function getFeaturedLandmarksForMap(mapId: MapId): PropertyImageEntry[] {
  const theme = getMapTheme(mapId);
  const byIndex = new Map(
    ALL_MAP_PROPERTY_IMAGE_ENTRIES.filter((e) => e.mapId === mapId).map((e) => [e.tileIndex, e])
  );
  return theme.featuredLandmarkTileIds
    .map((id) => byIndex.get(id))
    .filter((item): item is PropertyImageEntry => Boolean(item));
}

/**
 * Preload a specific image path safely in browser environments (no-op in Node tests).
 */
export function preloadImagePath(src: string): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (!src || preloadedUrls.has(src)) return;
  preloadedUrls.add(src);
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
}

/**
 * Preload a map's background and featured property thumbnails so transitions stay smooth.
 */
export function preloadMapThemeAssets(mapId: MapId): void {
  const theme = getMapTheme(mapId);
  preloadImagePath(theme.backgroundPath);
  preloadImagePath(FALLBACK_IMAGE_PATH);
  for (const landmark of getFeaturedLandmarksForMap(mapId)) {
    preloadImagePath(landmark.imagePath);
  }
}

export function getAllPropertyEntries(): PropertyImageEntry[] {
  return ALL_PROPERTY_IMAGE_ENTRIES;
}
