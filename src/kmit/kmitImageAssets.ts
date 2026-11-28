import type { PropertyImageEntry } from '../mapThemes/types';
import { KMIT_MAP_ID } from './kmitTheme';

export const KMIT_BACKGROUND_PATH = '/assets/themes/kmit/kmit-bg.jpg';

/**
 * Property & space image entries for KMITIANS-ONLY.
 * Uses actual KMIT Narayanguda campus photographs and clearly labels satirical
 * student-life transit/utility locations vs real physical campus spaces.
 */
export const KMIT_PROPERTY_IMAGES: PropertyImageEntry[] = [
  { mapId: KMIT_MAP_ID, tileIndex: 1, title: 'Gate Lane', locationLabel: 'Real Campus · KMIT Narayanguda', landmarkCaption: 'KMIT Entrance Road & Student Gate View', imagePath: '/assets/themes/kmit/1-gate-lane.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 3, title: 'Main Entrance', locationLabel: 'Real Campus · KMIT Narayanguda', landmarkCaption: 'Actual KMIT Main Campus Entrance', imagePath: '/assets/themes/kmit/3-main-entrance.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 5, title: 'Metro Shuttle', locationLabel: 'Satirical Transit · Narayanguda', landmarkCaption: 'Exit Rush to Narayanguda Metro', imagePath: '/assets/themes/kmit/5-metro-shuttle.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 6, title: 'Audi Corridor', locationLabel: 'Real Campus · Main Corridor', landmarkCaption: 'Corridor Leading to KMIT Auditorium', imagePath: '/assets/themes/kmit/6-corridor.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 8, title: 'Resting Lawn', locationLabel: 'Real Campus · Courtyard Hangout', landmarkCaption: 'Campus Student Resting & Hangout Spot', imagePath: '/assets/themes/kmit/8-resting-lawn.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 9, title: 'Academic Block B', locationLabel: 'Real Campus · Classroom Wing', landmarkCaption: 'KMIT Academic Classroom Building', imagePath: '/assets/themes/kmit/9-academic-wing.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 11, title: 'Seminar Hall 1', locationLabel: 'Real Campus · Seminar Block', landmarkCaption: 'KMIT Interactive Seminar Hall', imagePath: '/assets/themes/kmit/11-seminar-hall.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 12, title: 'Wi-Fi Server', locationLabel: 'Campus Tech Utility · IT Core', landmarkCaption: 'KMIT Lab Systems & Network Backbone', imagePath: '/assets/themes/kmit/12-server-lab.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 13, title: 'Classroom Wing', locationLabel: 'Real Campus · Lecture Halls', landmarkCaption: 'KMIT Engineering Lecture Hall', imagePath: '/assets/themes/kmit/13-lecture-hall.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 14, title: 'Staff Room', locationLabel: 'Real Campus · Faculty Area', landmarkCaption: 'KMIT Faculty & Staff Room Corridor', imagePath: '/assets/themes/kmit/14-staff-block.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 15, title: 'Audi Stair Rush', locationLabel: 'Satirical Transit · Campus Grounds', landmarkCaption: 'Pre-Session Dash Across Campus Grounds', imagePath: '/assets/themes/kmit/15-audi-walkway.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 16, title: 'Coding Lab 1', locationLabel: 'Real Campus · Computer Labs', landmarkCaption: 'KMIT Programming & Computer Laboratory', imagePath: '/assets/themes/kmit/16-programming-lab.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 18, title: 'AI & Data Lab', locationLabel: 'Real Campus · Tech Labs', landmarkCaption: 'KMIT AI, ML & Computing Laboratory', imagePath: '/assets/themes/kmit/18-ai-lab.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 19, title: 'Hackathon Hall', locationLabel: 'Real Event · KMIT 24h Hackathon', landmarkCaption: '24-Hour Coding & Hackathon Arena at KMIT', imagePath: '/assets/themes/kmit/19-coding-hall.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 21, title: 'Football Ground', locationLabel: 'Real Campus · Sports Ground', landmarkCaption: 'KMIT Outdoor Playground & Football Pitch', imagePath: '/assets/themes/kmit/21-football-ground.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 23, title: 'Basketball Court', locationLabel: 'Real Campus · Sports Court', landmarkCaption: 'KMIT Campus Basketball Court', imagePath: '/assets/themes/kmit/23-basketball-court.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 24, title: 'Green Quad', locationLabel: 'Real Campus · Green Grounds', landmarkCaption: 'Green Campus Courtyard at KMIT', imagePath: '/assets/themes/kmit/24-green-campus.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 25, title: 'Campus Walkway', locationLabel: 'Satirical Transit · Central Path', landmarkCaption: 'Central Campus Walkway Shortcut', imagePath: '/assets/themes/kmit/25-campus-walkway.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 26, title: 'Central Library', locationLabel: 'Real Campus · Central Library', landmarkCaption: 'KMIT Central Library Reading Hall', imagePath: '/assets/themes/kmit/26-central-library.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 27, title: 'E-Library Bay', locationLabel: 'Real Campus · Reference Library', landmarkCaption: 'Quiet Study Shelves Before Exam Week', imagePath: '/assets/themes/kmit/27-digital-library.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 28, title: 'Power Backup', locationLabel: 'Campus Utility · Lab Wing', landmarkCaption: 'Uninterruptible Lab Power & Systems', imagePath: '/assets/themes/kmit/28-power-backup.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 29, title: 'Clubs Arena', locationLabel: 'Real Campus · Student Clubs', landmarkCaption: 'KMIT Student Clubs (Recurse, Kreeda, Mudra)', imagePath: '/assets/themes/kmit/29-clubs-zone.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 31, title: 'Prakalp Expo', locationLabel: 'Real Event · Prakalp Showcase', landmarkCaption: 'KMIT Annual Prakalp Project Expo', imagePath: '/assets/themes/kmit/31-prakalp-expo.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 32, title: 'Main Auditorium', locationLabel: 'Real Campus · Auditorium', landmarkCaption: 'KMIT Main Auditorium Hall', imagePath: '/assets/themes/kmit/32-auditorium.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 34, title: 'Saanjh Stage', locationLabel: 'Real Event · Saanjh Cultural Fest', landmarkCaption: 'KMIT Annual Saanjh Cultural Celebration', imagePath: '/assets/themes/kmit/34-saanjh-stage.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 35, title: 'Back-Gate Auto', locationLabel: 'Satirical Transit · Narayanguda Road', landmarkCaption: 'Last-Minute Auto Stand Outside Campus', imagePath: '/assets/themes/kmit/35-auto-stand.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 37, title: 'KMIT Canteen', locationLabel: 'Real Campus · Student Cafeteria', landmarkCaption: 'Iconic KMIT Campus Canteen & Chai Hub', imagePath: '/assets/themes/kmit/37-canteen.jpg' },
  { mapId: KMIT_MAP_ID, tileIndex: 39, title: 'Main Campus', locationLabel: 'Real Campus · KMIT Narayanguda', landmarkCaption: 'Flagship KMIT Hyderabad Main Academic Block', imagePath: '/assets/themes/kmit/39-main-campus.jpg' },
];
