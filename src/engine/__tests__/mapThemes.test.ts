import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { MAP_LIST } from '../../data/maps';
import {
  ALL_MAP_PROPERTY_IMAGE_ENTRIES,
  FALLBACK_IMAGE_PATH,
  getContrastTextColor,
  getFeaturedLandmarksForMap,
  getImageAttribution,
  getMapTheme,
  getPropertyVisual,
} from '../../mapThemes';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

function assertPublicAssetExists(assetPath: string, minBytes = 3000) {
  const diskPath = path.join(PUBLIC_DIR, assetPath.replace(/^\/+/, ''));
  assert.ok(fs.existsSync(diskPath), `Expected asset file to exist on disk: ${diskPath}`);
  const stat = fs.statSync(diskPath);
  assert.ok(stat.size >= minBytes, `Asset ${assetPath} is unexpectedly small (${stat.size} bytes)`);
}

test('THEME-01: all 4 maps have distinct background images & existing files on disk', () => {
  assertPublicAssetExists(FALLBACK_IMAGE_PATH);

  const seenBackgrounds = new Set<string>();
  for (const map of MAP_LIST) {
    const theme = getMapTheme(map.id);
    assert.ok(theme.backgroundPath, `${map.id} missing backgroundPath`);
    assert.ok(!seenBackgrounds.has(theme.backgroundPath), `Duplicate map background: ${theme.backgroundPath}`);
    seenBackgrounds.add(theme.backgroundPath);
    assertPublicAssetExists(theme.backgroundPath);

    const attr = getImageAttribution(theme.backgroundPath);
    assert.ok(attr, `Missing attribution metadata for map background ${theme.backgroundPath}`);
    assert.ok(attr.artist.length > 0 && attr.license.length > 0);

    const featured = getFeaturedLandmarksForMap(map.id);
    assert.ok(featured.length >= 3, `${map.id} should feature at least 3 landmarks`);
  }
});

test('THEME-02: every purchasable tile across all 4 maps has a unique photo, file on disk, and attribution', () => {
  const seenImagePaths = new Set<string>();
  const seenSourceUrls = new Set<string>();
  let totalChecked = 0;

  for (const map of MAP_LIST) {
    for (const tile of map.tiles) {
      if (tile.kind !== 'property' && tile.kind !== 'transport' && tile.kind !== 'utility') {
        continue;
      }
      totalChecked += 1;
      const visual = getPropertyVisual(map.id, tile);
      assert.equal(visual.isFallback, false, `Tile ${map.id}:${tile.index} (${tile.name}) fell back unexpectedly`);
      assert.ok(visual.locationLabel.length > 0, `Tile ${map.id}:${tile.index} missing locationLabel`);
      assert.ok(visual.landmarkCaption.length > 0, `Tile ${map.id}:${tile.index} missing landmarkCaption`);
      assert.ok(!seenImagePaths.has(visual.imagePath), `Duplicate imagePath ${visual.imagePath}`);
      seenImagePaths.add(visual.imagePath);

      assertPublicAssetExists(visual.imagePath);
      const attr = getImageAttribution(visual.imagePath);
      assert.ok(attr, `Missing attribution for ${visual.imagePath}`);
      assert.ok(!seenSourceUrls.has(attr.sourceUrl), `Duplicate image sourceUrl ${attr.sourceUrl}`);
      seenSourceUrls.add(attr.sourceUrl);
    }
  }

  assert.equal(totalChecked, ALL_MAP_PROPERTY_IMAGE_ENTRIES.length);
  assert.equal(totalChecked, 159);
});

test('THEME-03: fallback & contrast helpers handle special spaces and bright property colors', () => {
  const goTile = MAP_LIST[0].tiles[0];
  const fallbackVisual = getPropertyVisual('metros', goTile);
  assert.equal(fallbackVisual.isFallback, true);
  assert.equal(fallbackVisual.fallbackPath, FALLBACK_IMAGE_PATH);

  // Light/bright property group colors must get dark text instead of white text
  assert.equal(getContrastTextColor('#FACC15'), '#1C1917');
  assert.equal(getContrastTextColor('#EAB308'), '#1C1917');
  assert.equal(getContrastTextColor('#38BDF8'), '#1C1917');

  // Dark/rich property group colors must get white text
  assert.equal(getContrastTextColor('#8B5A2B'), '#FFFFFF');
  assert.equal(getContrastTextColor('#2563EB'), '#FFFFFF');
  assert.equal(getContrastTextColor('#92400E'), '#FFFFFF');
});
