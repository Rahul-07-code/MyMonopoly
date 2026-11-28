import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_ATTRIBUTIONS = path.join(ROOT, 'src', 'ipl', 'iplAttributions.ts');
const OUT_CREDITS = path.join(ROOT, 'IPL_ASSETS_CREDITS.md');
const USER_AGENT = 'MyMonopolyIPLFetcher/1.0 (https://github.com/Rahul-07-code/MyMonopoly; media-fetch)';

const TARGETS = [
  // Map Background
  {
    key: 'ipl/bg',
    localRel: '/assets/themes/ipl/ipl-bg.jpg',
    width: 1280,
    wiki: 'Melbourne_Cricket_Ground',
    commons: ['cricket stadium night lights', 'cricket match stadium'],
  },
  // T1 – Local Grounds
  {
    key: 'ipl/1',
    localRel: '/assets/themes/ipl/1-local-ground.jpg',
    width: 800,
    wiki: 'Cricket_pitch',
    commons: ['cricket pitch grass ground India', 'local cricket match ground pitch'],
  },
  {
    key: 'ipl/3',
    localRel: '/assets/themes/ipl/3-practice-nets.jpg',
    width: 800,
    wiki: 'Cricket_nets',
    commons: ['cricket practice nets batting', 'cricket nets training'],
  },
  // Transport 1 – Star Sports Rights
  {
    key: 'ipl/5',
    localRel: '/assets/themes/ipl/5-star-sports-rights.jpg',
    width: 800,
    wiki: 'Outside_broadcasting',
    commons: ['sports television broadcast camera stadium', 'television broadcast control room sports'],
  },
  // T2 – Training Facilities
  {
    key: 'ipl/6',
    localRel: '/assets/themes/ipl/6-training-academy.jpg',
    width: 800,
    wiki: 'Cricket_bat',
    commons: ['cricket coaching', 'cricket batting practice'],
  },
  {
    key: 'ipl/8',
    localRel: '/assets/themes/ipl/8-skills-lab.jpg',
    width: 800,
    wiki: 'Cricket_ball',
    commons: ['cricket ball red leather seam', 'cricket bat and ball equipment'],
  },
  {
    key: 'ipl/9',
    localRel: '/assets/themes/ipl/9-youth-centre.jpg',
    width: 800,
    wiki: 'Under-19_Cricket_World_Cup',
    commons: ['youth cricket match batting', 'junior cricket players pitch'],
  },
  // T3 – Domestic Stadiums
  {
    key: 'ipl/11',
    localRel: '/assets/themes/ipl/11-sawai-mansingh.jpg',
    width: 800,
    wiki: 'Sawai_Mansingh_Stadium',
    commons: ['Sawai Mansingh Stadium Jaipur', 'Jaipur cricket stadium'],
  },
  // Utility 1 – Stadium Power Grid
  {
    key: 'ipl/12',
    localRel: '/assets/themes/ipl/12-stadium-power.jpg',
    width: 800,
    wiki: 'Floodlight_(sport)',
    commons: ['stadium floodlights night cricket', 'cricket stadium floodlight tower'],
  },
  {
    key: 'ipl/13',
    localRel: '/assets/themes/ipl/13-arun-jaitley.jpg',
    width: 800,
    wiki: 'Arun_Jaitley_Cricket_Stadium',
    commons: ['Arun Jaitley Stadium Delhi', 'Feroz Shah Kotla stadium Delhi'],
  },
  {
    key: 'ipl/14',
    localRel: '/assets/themes/ipl/14-chinnaswamy.jpg',
    width: 800,
    wiki: 'M._Chinnaswamy_Stadium',
    commons: ['M. Chinnaswamy Stadium Bangalore', 'Chinnaswamy Stadium Bengaluru'],
  },
  // Transport 2 – Sony LIV Rights
  {
    key: 'ipl/15',
    localRel: '/assets/themes/ipl/15-sony-liv-rights.jpg',
    width: 800,
    wiki: 'Sports_broadcasting',
    commons: ['cricket television camera crew stadium', 'live sports broadcast studio'],
  },
  // T4 – Iconic IPL Stadiums
  {
    key: 'ipl/16',
    localRel: '/assets/themes/ipl/16-rajiv-gandhi.jpg',
    width: 800,
    wiki: 'Rajiv_Gandhi_International_Cricket_Stadium',
    commons: ['Rajiv Gandhi International Cricket Stadium Hyderabad', 'Uppal cricket stadium Hyderabad'],
  },
  {
    key: 'ipl/18',
    localRel: '/assets/themes/ipl/18-eden-gardens.jpg',
    width: 800,
    wiki: 'Eden_Gardens',
    commons: ['Eden Gardens Kolkata cricket stadium', 'Eden Gardens stadium crowd'],
  },
  {
    key: 'ipl/19',
    localRel: '/assets/themes/ipl/19-chidambaram.jpg',
    width: 800,
    wiki: 'M._A._Chidambaram_Stadium',
    commons: ['M. A. Chidambaram Stadium Chepauk Chennai', 'Chepauk cricket stadium Chennai'],
  },
  // T5 – Premier Franchises South & West
  {
    key: 'ipl/21',
    localRel: '/assets/themes/ipl/21-chennai-super-kings.jpg',
    width: 800,
    wiki: 'Chennai_Super_Kings',
    commons: ['Chepauk stadium Chennai match crowd', 'Chennai cricket fans stadium'],
  },
  {
    key: 'ipl/23',
    localRel: '/assets/themes/ipl/23-mumbai-indians.jpg',
    width: 800,
    wiki: 'Brabourne_Stadium',
    commons: ['Brabourne Stadium Mumbai', 'cricket match crowd India'],
  },
  {
    key: 'ipl/24',
    localRel: '/assets/themes/ipl/24-rcb-bengaluru.jpg',
    width: 800,
    wiki: 'Royal_Challengers_Bengaluru',
    commons: ['Bengaluru cricket stadium crowd night', 'Bangalore cricket match stadium'],
  },
  // Transport 3 – JioCinema Rights
  {
    key: 'ipl/25',
    localRel: '/assets/themes/ipl/25-jiocinema-rights.jpg',
    width: 800,
    wiki: 'Streaming_media',
    commons: ['satellite dish broadcast truck stadium', 'mobile streaming sports event'],
  },
  // T6 – Premier Franchises North & East
  {
    key: 'ipl/26',
    localRel: '/assets/themes/ipl/26-kkr-kolkata.jpg',
    width: 800,
    wiki: 'Kolkata_Knight_Riders',
    commons: ['Eden Gardens night match Kolkata', 'Kolkata cricket stadium match'],
  },
  {
    key: 'ipl/27',
    localRel: '/assets/themes/ipl/27-sunrisers-hyderabad.jpg',
    width: 800,
    wiki: 'Sunrisers_Hyderabad',
    commons: ['Hyderabad cricket stadium match night', 'cricket match crowd India'],
  },
  // Utility 2 – Broadcast Tower
  {
    key: 'ipl/28',
    localRel: '/assets/themes/ipl/28-broadcast-tower.jpg',
    width: 800,
    wiki: 'Telecommunications_tower',
    commons: ['broadcast antenna tower sunset', 'television transmission tower'],
  },
  {
    key: 'ipl/29',
    localRel: '/assets/themes/ipl/29-rajasthan-royals.jpg',
    width: 800,
    wiki: 'Rajasthan_Royals',
    commons: ['Jaipur cricket match stadium crowd', 'Indian Premier League cricket match'],
  },
  // T7 – Elite Cricket Business
  {
    key: 'ipl/31',
    localRel: '/assets/themes/ipl/31-narendra-modi-stadium.jpg',
    width: 800,
    wiki: 'Narendra_Modi_Stadium',
    commons: ['Narendra Modi Stadium Ahmedabad', 'Motera cricket stadium Ahmedabad'],
  },
  {
    key: 'ipl/32',
    localRel: '/assets/themes/ipl/32-wankhede-stadium.jpg',
    width: 800,
    wiki: 'Wankhede_Stadium',
    commons: ['Wankhede Stadium Mumbai', 'Wankhede cricket stadium'],
  },
  {
    key: 'ipl/34',
    localRel: '/assets/themes/ipl/34-delhi-capitals.jpg',
    width: 800,
    wiki: 'Delhi_Capitals',
    commons: ['Delhi cricket stadium match floodlights', 'Twenty20 cricket match stadium India'],
  },
  // Transport 4 – ICC Tournament Deal
  {
    key: 'ipl/35',
    localRel: '/assets/themes/ipl/35-icc-tournament.jpg',
    width: 800,
    wiki: 'The_Ashes',
    commons: ['cricket trophy', 'Lord\'s Cricket Ground'],
  },
  // T8 – Championship Crown
  {
    key: 'ipl/37',
    localRel: '/assets/themes/ipl/37-gujarat-titans.jpg',
    width: 800,
    wiki: 'Sardar_Vallabhbhai_Patel_Stadium',
    commons: ['Ahmedabad Sabarmati cricket', 'Gujarat cricket stadium'],
  },
  {
    key: 'ipl/39',
    localRel: '/assets/themes/ipl/39-lucknow-super-giants.jpg',
    width: 800,
    wiki: 'BRSABV_Ekana_Cricket_Stadium',
    commons: ['Ekana Cricket Stadium Lucknow', 'Lucknow cricket stadium'],
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 429 || res.status >= 500) {
        await sleep(1200 * (i + 1));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      await sleep(800 * (i + 1));
    }
  }
  return null;
}

function cleanText(raw, fallback = 'Wikimedia Commons Contributor') {
  if (!raw || typeof raw !== 'string') return fallback;
  const stripped = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.slice(0, 120) || fallback;
}

function isRasterImageMime(mime, title = '') {
  const m = (mime || '').toLowerCase();
  const t = title.toLowerCase();
  if (t.endsWith('.svg') || t.endsWith('.pdf') || t.endsWith('.tif') || t.endsWith('.tiff') || t.endsWith('.ogv') || t.endsWith('.webm')) {
    return false;
  }
  return m === 'image/jpeg' || m === 'image/png' || m === 'image/webp' || t.endsWith('.jpg') || t.endsWith('.jpeg') || t.endsWith('.png') || t.endsWith('.webp');
}

async function queryCommonsFileInfoByTitle(fileTitle, targetWidth) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(fileTitle)}&prop=imageinfo&iiprop=url|extmetadata|dimensions|mime&iiurlwidth=${targetWidth}&format=json&origin=*`;
  const data = await fetchJson(url);
  const pages = data?.query?.pages;
  if (!pages) return null;
  for (const page of Object.values(pages)) {
    const ii = page?.imageinfo?.[0];
    if (!ii) continue;
    if (!isRasterImageMime(ii.mime, page.title)) continue;
    if ((ii.width || 0) < 400) continue;
    return {
      title: page.title,
      thumbUrl: ii.thumburl || ii.url,
      pageUrl: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      artist: cleanText(ii.extmetadata?.Artist?.value),
      license: cleanText(ii.extmetadata?.LicenseShortName?.value, 'Wikimedia Commons'),
      width: ii.width,
      height: ii.height,
    };
  }
  return null;
}

async function getWikiPrimaryCandidate(wikiArticle, targetWidth, usedSources) {
  if (!wikiArticle) return null;
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiArticle)}`;
  const data = await fetchJson(url);
  if (!data) return null;
  const origUrl = data.originalimage?.source;
  if (!origUrl) return null;
  const lastSeg = decodeURIComponent(origUrl.split('/').pop()?.split('?')[0] || '');
  if (!lastSeg) return null;
  const fileTitle = lastSeg.startsWith('File:') ? lastSeg : `File:${lastSeg}`;
  const info = await queryCommonsFileInfoByTitle(fileTitle, targetWidth);
  if (info && !usedSources.has(info.pageUrl)) {
    return info;
  }
  return null;
}

async function searchCommonsCandidate(query, targetWidth, usedSources) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`filetype:bitmap ${query}`)}&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata|dimensions|mime&iiurlwidth=${targetWidth}&format=json&origin=*`;
  const data = await fetchJson(url);
  const pages = Object.values(data?.query?.pages || {});
  pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  for (const page of pages) {
    const ii = page?.imageinfo?.[0];
    if (!ii) continue;
    if (!isRasterImageMime(ii.mime, page.title)) continue;
    const w = ii.width || 0;
    const h = ii.height || 1;
    if (w < 500 || w / h < 0.7) continue;
    const lower = page.title.toLowerCase();
    if (lower.includes('map') || lower.includes('diagram') || lower.includes('logo') || lower.includes('flag') || lower.includes('seal')) {
      continue;
    }
    const pageUrl = ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`;
    if (usedSources.has(pageUrl)) continue;
    return {
      title: page.title,
      thumbUrl: ii.thumburl || ii.url,
      pageUrl,
      artist: cleanText(ii.extmetadata?.Artist?.value),
      license: cleanText(ii.extmetadata?.LicenseShortName?.value, 'Wikimedia Commons'),
      width: ii.width,
      height: ii.height,
    };
  }
  return null;
}

async function downloadFile(url, destPath) {
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(12000),
      });
      if (res.status === 429 || res.status >= 500) {
        await sleep(1000 * (i + 1));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 3000) throw new Error(`Downloaded image too small (${buf.length} bytes)`);
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.writeFile(destPath, buf);
      return buf.length;
    } catch (err) {
      if (i === 1) throw err;
      await sleep(800);
    }
  }
  throw new Error(`Failed after retries: ${url}`);
}

async function loadExistingAttributions() {
  try {
    const raw = await fs.readFile(OUT_ATTRIBUTIONS, 'utf8');
    const idx = raw.indexOf('{');
    if (idx === -1) return {};
    const jsonPart = raw.slice(idx).replace(/;\s*$/, '');
    return JSON.parse(jsonPart);
  } catch {
    return {};
  }
}

async function main() {
  const existingAttributions = await loadExistingAttributions();
  const usedSources = new Set();
  const attributions = {};
  const failures = [];

  for (const attr of Object.values(existingAttributions)) {
    if (attr?.pageUrl) usedSources.add(attr.pageUrl);
  }

  console.log(`Fetching curated Wikimedia/Wikipedia IPL assets (${TARGETS.length} total)...`);

  for (let i = 0; i < TARGETS.length; i++) {
    const t = TARGETS[i];
    const destPath = path.join(ROOT, 'public', t.localRel.replace(/^\/+/, ''));

    const existingAttr = existingAttributions[t.localRel];
    if (existingAttr) {
      try {
        const stat = await fs.stat(destPath);
        if (stat.size >= 3000) {
          attributions[t.localRel] = existingAttr;
          continue;
        }
      } catch {
        // re-fetch
      }
    }

    let candidate = null;
    if (t.wiki) {
      candidate = await getWikiPrimaryCandidate(t.wiki, t.width, usedSources);
    }
    if (!candidate) {
      for (const q of t.commons) {
        candidate = await searchCommonsCandidate(q, t.width, usedSources);
        if (candidate) break;
      }
    }

    if (!candidate) {
      console.error(`MISS [${t.key}]: no candidate found`);
      failures.push(t.key);
      continue;
    }

    try {
      const bytes = await downloadFile(candidate.thumbUrl, destPath);
      usedSources.add(candidate.pageUrl);
      attributions[t.localRel] = {
        localPath: t.localRel,
        sourceUrl: candidate.thumbUrl,
        pageUrl: candidate.pageUrl,
        artist: candidate.artist,
        license: candidate.license,
        dimensions: { width: candidate.width, height: candidate.height },
      };
      console.log(`[${i + 1}/${TARGETS.length}] OK ${t.key} -> ${t.localRel} (${Math.round(bytes / 1024)}KB, ${candidate.license})`);
    } catch (err) {
      console.error(`ERR [${t.key}]:`, err.message);
      failures.push(t.key);
    }

    await sleep(150);
  }

  const tsContent = `import type { ImageAttribution } from '../mapThemes/types';

/**
 * Auto-generated attribution & source registry for Map 6: IPL Cricket Universe.
 * Every file path references a verified local asset under public/assets/themes/ipl/.
 */
export const IPL_IMAGE_ATTRIBUTIONS: Record<string, ImageAttribution> = ${JSON.stringify(attributions, null, 2)};
`;
  await fs.writeFile(OUT_ATTRIBUTIONS, tsContent, 'utf8');

  // Generate IPL_ASSETS_CREDITS.md
  const rows = Object.values(attributions)
    .map(
      (a) =>
        `| \`${a.localPath}\` | ${a.artist.replace(/\|/g, '\\|')} | ${a.license.replace(/\|/g, '\\|')} | [Wikimedia Commons](${a.pageUrl}) |`
    )
    .join('\n');

  const creditsMd = `# IPL Cricket Universe – Visual Asset Credits & Licenses

All images for **Map 6 – IPL Cricket Universe** are stored locally under \`public/assets/themes/ipl/\` and sourced from Wikimedia Commons / Wikipedia under open licenses (CC BY / CC BY-SA / Public Domain). No external hotlinking is used at runtime.

| Local Asset Path | Photographer / Author | License | Source |
|---|---|---|---|
${rows}
`;
  await fs.writeFile(OUT_CREDITS, creditsMd, 'utf8');

  console.log(`\nDone. Success: ${Object.keys(attributions).length}/${TARGETS.length}, Failures: ${failures.length}`);
  if (failures.length > 0) {
    console.log('Failed keys:', failures);
    process.exitCode = 1;
  }
}

main();
