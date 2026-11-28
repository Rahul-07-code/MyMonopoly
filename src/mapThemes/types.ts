import type { MapId } from '../engine/types';

export interface ImageAttribution {
  /** Local public path served from /assets/themes/... */
  localPath: string;
  /** External Wikimedia Commons / Wikipedia source URL used to download and credit */
  sourceUrl: string;
  /** Commons page / original image page URL */
  pageUrl: string;
  /** Photographer / author credit */
  artist: string;
  /** Short license label (e.g. CC BY-SA 4.0, Public domain) */
  license: string;
  /** Original pixel dimensions captured at fetch time */
  dimensions?: { width: number; height: number };
}

export interface MapThemeEntry {
  mapId: MapId;
  tagline: string;
  geoRegion: string;
  description: string;
  backgroundPath: string;
  thumbnailPath: string;
  featuredLandmarkTileIds: number[];
  /** Visual styling hints for blending atmospheric backdrop with crisp legible foregrounds */
  backdropTint: string;
  badgeBg: string;
}

export interface PropertyImageEntry {
  mapId: MapId;
  tileIndex: number;
  title: string;
  locationLabel: string;
  landmarkCaption: string;
  imagePath: string;
  /** Optional CSS object-position crop hint (e.g., 'center 35%') */
  objectPosition?: string;
}
