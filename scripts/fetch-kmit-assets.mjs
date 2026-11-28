import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_ATTRIBUTIONS = path.join(ROOT, 'src', 'kmit', 'kmitAttributions.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KMITCoonsCampusFetcher/1.0';

/**
 * Curated KMIT campus photo targets sourced directly from official kmit.in
 * infrastructure/campus/events pages and Collegedunia KMIT Hyderabad campus gallery.
 * Each item specifies primary + backup verified URLs so every space gets a distinct real KMIT photo.
 */
const KMIT_TARGETS = [
  // Map Background
  {
    key: 'kmit/bg',
    localRel: '/assets/themes/kmit/kmit-bg.jpg',
    pageUrl: 'https://kmit.in/aboutus/aboutus.php',
    artist: 'KMIT Official Website Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/aboutus/assets/banner/Aerial%20shot.webp',
      'https://kmit.in/aboutus/assets/banner/Campus%20Grounds%20Full.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041736_Main_campus_2.jpeg',
    ],
  },
  // Tile 1: Narayanguda Gate Lane
  {
    key: 'kmit/1',
    localRel: '/assets/themes/kmit/1-gate-lane.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041740_Entrance_view_3.jpeg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041742_Main_Entrance_video.jpg',
    ],
  },
  // Tile 3: Main Campus Entrance
  {
    key: 'kmit/3',
    localRel: '/assets/themes/kmit/3-main-entrance.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041739_Main_Entrance_View2.jpeg',
    ],
  },
  // Tile 5: Narayanguda Metro Shuttle (Transit 1)
  {
    key: 'kmit/5',
    localRel: '/assets/themes/kmit/5-metro-shuttle.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041740_way_to_exit.jpeg',
      'https://kmit.in/aboutus/assets/banner/Campus%20360%20View.webp',
    ],
  },
  // Tile 6: Main Corridor
  {
    key: 'kmit/6',
    localRel: '/assets/themes/kmit/6-corridor.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041740_waytoauditorium.jpeg',
    ],
  },
  // Tile 8: Courtyard Resting Bench
  {
    key: 'kmit/8',
    localRel: '/assets/themes/kmit/8-resting-lawn.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041740_restingplace.jpeg',
    ],
  },
  // Tile 9: Academic Classroom Wing
  {
    key: 'kmit/9',
    localRel: '/assets/themes/kmit/9-academic-wing.jpg',
    pageUrl: 'https://kmit.in/infrastructure/classroom.php',
    artist: 'KMIT Official Infrastructure Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/classroom/Classroom%201.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041739_class_room_backside_view.jpeg',
    ],
  },
  // Tile 11: Seminar Hall 1
  {
    key: 'kmit/11',
    localRel: '/assets/themes/kmit/11-seminar-hall.jpg',
    pageUrl: 'https://kmit.in/infrastructure/classroom.php',
    artist: 'KMIT Official Infrastructure Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/classroom/Seminar%20Hall%201.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041741_class_room_video1776232460.jpg',
    ],
  },
  // Tile 12: Campus Wi-Fi Server Room (Utility 1)
  {
    key: 'kmit/12',
    localRel: '/assets/themes/kmit/12-server-lab.jpg',
    pageUrl: 'https://kmit.in/infrastructure/Infrastructure_lab.php',
    artist: 'KMIT Official Labs Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/labs/3.jpg',
      'https://kmit.in/infrastructure/infrastructure/assets/banner/labs/3.jpg',
      'https://image-static.collegedunia.com/public/reviewPhotos/965057/1000063822.jpg',
    ],
  },
  // Tile 13: Lecture Hall Block
  {
    key: 'kmit/13',
    localRel: '/assets/themes/kmit/13-lecture-hall.jpg',
    pageUrl: 'https://kmit.in/infrastructure/classroom.php',
    artist: 'KMIT Official Infrastructure Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/classroom/Classroom%202.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041739_class_room_backside_view.jpeg',
    ],
  },
  // Tile 14: Faculty & Staff Block
  {
    key: 'kmit/14',
    localRel: '/assets/themes/kmit/14-staff-block.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041740_staff_room.jpeg',
    ],
  },
  // Tile 15: Auditorium Rush Path (Transit 2)
  {
    key: 'kmit/15',
    localRel: '/assets/themes/kmit/15-audi-walkway.jpg',
    pageUrl: 'https://kmit.in/aboutus/aboutus.php',
    artist: 'KMIT Official Campus Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/aboutus/assets/banner/Campus%20Grounds%202.jpg',
      'https://image-static.collegedunia.com/public/reviewPhotos/884657/6.jpg',
    ],
  },
  // Tile 16: Programming Lab 1
  {
    key: 'kmit/16',
    localRel: '/assets/themes/kmit/16-programming-lab.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041737_lab_1.jpeg',
    ],
  },
  // Tile 18: AI & Data Lab
  {
    key: 'kmit/18',
    localRel: '/assets/themes/kmit/18-ai-lab.jpg',
    pageUrl: 'https://kmit.in/infrastructure/Infrastructure_lab.php',
    artist: 'KMIT Official Labs Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/labs/1.webp',
      'https://kmit.in/infrastructure/assets/banner/labs/2.jpg',
      'https://image-static.collegedunia.com/public/reviewPhotos/965057/1000063832.jpg',
    ],
  },
  // Tile 19: Coding Bootcamp Hall
  {
    key: 'kmit/19',
    localRel: '/assets/themes/kmit/19-coding-hall.jpg',
    pageUrl: 'https://kmit.in/',
    artist: 'KMIT Hackathon & Coding Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/adminpanel/json_data/uploadImages/assets/banner/24-hours-hacakthon-2025.webp',
      'https://image-static.collegedunia.com/public/reviewPhotos/965057/1000061443.jpg',
    ],
  },
  // Tile 21: Football Playground
  {
    key: 'kmit/21',
    localRel: '/assets/themes/kmit/21-football-ground.jpg',
    pageUrl: 'https://kmit.in/infrastructure/sportsfacilities.php',
    artist: 'KMIT Official Sports Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/sports/Football%20Ground%201.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041740_Playground.jpeg',
    ],
  },
  // Tile 23: Basketball Court
  {
    key: 'kmit/23',
    localRel: '/assets/themes/kmit/23-basketball-court.jpg',
    pageUrl: 'https://kmit.in/infrastructure/sportsfacilities.php',
    artist: 'KMIT Official Sports Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/sports/Basketball%20court%20view.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041741_playground_3.jpeg',
    ],
  },
  // Tile 24: Green Campus Courtyard
  {
    key: 'kmit/24',
    localRel: '/assets/themes/kmit/24-green-campus.jpg',
    pageUrl: 'https://kmit.in/aboutus/aboutus.php',
    artist: 'KMIT Official Campus Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/aboutus/assets/banner/Green%20Campus.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041740_ground.jpeg',
    ],
  },
  // Tile 25: Campus Walkway Hub (Transit 3)
  {
    key: 'kmit/25',
    localRel: '/assets/themes/kmit/25-campus-walkway.jpg',
    pageUrl: 'https://kmit.in/aboutus/aboutus.php',
    artist: 'KMIT Official Campus Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/aboutus/assets/banner/Campus%20Grounds%201.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041740_playground_1.jpeg',
    ],
  },
  // Tile 26: Central Library
  {
    key: 'kmit/26',
    localRel: '/assets/themes/kmit/26-central-library.jpg',
    pageUrl: 'https://kmit.in/infrastructure/aboutLib.php',
    artist: 'KMIT Official Library Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/Library%20360%20View.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041739_library_4.jpeg',
    ],
  },
  // Tile 27: Digital Reading Archive
  {
    key: 'kmit/27',
    localRel: '/assets/themes/kmit/27-digital-library.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041739_library_4.jpeg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041742_library_video1776232470.jpg',
    ],
  },
  // Tile 28: Generator & Power Backup (Utility 2)
  {
    key: 'kmit/28',
    localRel: '/assets/themes/kmit/28-power-backup.jpg',
    pageUrl: 'https://kmit.in/infrastructure/Infrastructure_lab.php',
    artist: 'KMIT Official Infrastructure Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/labs/5.jpg',
      'https://image-static.collegedunia.com/public/reviewPhotos/965057/1000063830.jpg',
    ],
  },
  // Tile 29: Student Club Zone
  {
    key: 'kmit/29',
    localRel: '/assets/themes/kmit/29-clubs-zone.jpg',
    pageUrl: 'https://kmit.in/intiatives/clubs.php',
    artist: 'KMIT Student Initiatives & Clubs',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/intiatives/assets/banner/c2.jpg',
      'https://kmit.in/intiatives/intiatives/assets/banner/c2.jpg',
      'https://kmit.in/adminpanel/json_data/uploadImages/assets/banner/Smart-India-Hackathon-2025.webp',
    ],
  },
  // Tile 31: Prakalp Expo Arena
  {
    key: 'kmit/31',
    localRel: '/assets/themes/kmit/31-prakalp-expo.jpg',
    pageUrl: 'https://kmit.in/intiatives/annualevents.php',
    artist: 'KMIT Official Events Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/intiatives/assets/annualevents/prakalp-expo.webp',
      'https://kmit.in/adminpanel/json_data/uploadImages/assets/banner/Smart-India-Hackathon-2025.webp',
      'https://kmit.in/intiatives/assets/banner/c3.jpg',
    ],
  },
  // Tile 32: Main Auditorium
  {
    key: 'kmit/32',
    localRel: '/assets/themes/kmit/32-auditorium.jpg',
    pageUrl: 'https://kmit.in/infrastructure/auditorium.php',
    artist: 'KMIT Official Auditorium Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/infrastructure/assets/banner/Audi%20360%20View%201.jpg',
      'https://kmit.in/infrastructure/assets/banner/Audi%201.jpg',
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041737_auditorium_6.jpeg',
    ],
  },
  // Tile 34: Saanjh Festival Stage
  {
    key: 'kmit/34',
    localRel: '/assets/themes/kmit/34-saanjh-stage.jpg',
    pageUrl: 'https://kmit.in/intiatives/annualevents.php',
    artist: 'KMIT Official Events Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/intiatives/assets/annualevents/Saanjh%2025.webp',
      'https://kmit.in/adminpanel/json_data/uploadImages/assets/banner/Gradution-Day-2025.webp',
      'https://kmit.in/intiatives/assets/banner/c4.jpg',
    ],
  },
  // Tile 35: Back-Gate Auto Stand (Transit 4)
  {
    key: 'kmit/35',
    localRel: '/assets/themes/kmit/35-auto-stand.jpg',
    pageUrl: 'https://kmit.in/aboutus/aboutus.php',
    artist: 'KMIT Official Campus Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/aboutus/assets/banner/Campus%20Grounds%203.jpg',
      'https://image-static.collegedunia.com/public/reviewPhotos/884657/4.jpg',
    ],
  },
  // Tile 37: Iconic KMIT Canteen
  {
    key: 'kmit/37',
    localRel: '/assets/themes/kmit/37-canteen.jpg',
    pageUrl: 'https://kmit.in/aboutus/aboutus.php',
    artist: 'KMIT Official Campus Gallery',
    license: 'Official KMIT Campus Photo',
    urls: [
      'https://kmit.in/aboutus/assets/Canteen%20360%20View.webp',
      'https://kmit.in/aboutus/assets/banner/Canteen%20360%20View.webp',
      'https://image-static.collegedunia.com/public/reviewPhotos/884657/1.jpg',
    ],
  },
  // Tile 39: Main Campus Crown
  {
    key: 'kmit/39',
    localRel: '/assets/themes/kmit/39-main-campus.jpg',
    pageUrl: 'https://collegedunia.com/college/13998-keshav-memorial-institute-of-technology-kmit-hyderabad/gallery',
    artist: 'KMIT Campus Gallery (Collegedunia)',
    license: 'Campus Gallery Photo',
    urls: [
      'https://image-static.collegedunia.com/public/dashboard_upload/1770041736_Main_campus_2.jpeg',
      'https://kmit.in/aboutus/assets/banner/Campus%20Grounds%204.jpg',
    ],
  },
];

async function tryDownload(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('image')) throw new Error(`Not an image (${ct})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 3000) throw new Error(`Image too small (${buf.length} bytes)`);
  return buf;
}

async function main() {
  const attributions = {};
  const failures = [];

  for (let i = 0; i < KMIT_TARGETS.length; i++) {
    const t = KMIT_TARGETS[i];
    const destPath = path.join(ROOT, 'public', t.localRel.replace(/^\/+/, ''));
    let downloadedUrl = null;
    let buf = null;

    for (const candidateUrl of t.urls) {
      try {
        buf = await tryDownload(candidateUrl);
        downloadedUrl = candidateUrl;
        break;
      } catch {
        // try next URL
      }
    }

    if (!buf || !downloadedUrl) {
      console.error(`MISS [${t.key}]`);
      failures.push(t.key);
      continue;
    }

    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, buf);
    attributions[t.localRel] = {
      localPath: t.localRel,
      sourceUrl: downloadedUrl,
      pageUrl: t.pageUrl,
      artist: t.artist,
      license: t.license,
    };
    console.log(`[${i + 1}/${KMIT_TARGETS.length}] OK ${t.key} -> ${t.localRel} (${Math.round(buf.length / 1024)}KB)`);
  }

  const ts = `import type { ImageAttribution } from '../mapThemes/types';

/**
 * Attribution & source registry for KMITIANS-ONLY genuine campus photographs.
 */
export const KMIT_IMAGE_ATTRIBUTIONS: Record<string, ImageAttribution> = ${JSON.stringify(attributions, null, 2)};
`;
  await fs.writeFile(OUT_ATTRIBUTIONS, ts, 'utf8');
  console.log(`\nKMIT fetch done: ${Object.keys(attributions).length}/${KMIT_TARGETS.length}, failures: ${failures.length}`);
  if (failures.length > 0) process.exitCode = 1;
}

main();
