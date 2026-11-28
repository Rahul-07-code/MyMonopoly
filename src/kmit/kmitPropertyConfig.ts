import type { GroupDef, Tile } from '../engine/types';

/**
 * KMITIANS-ONLY Property & Campus Space Configuration (40 spaces).
 * Combines real KMIT Narayanguda campus locations with satirical student-life
 * chaos spaces (`flags: ['kmit_space:...']`) clearly distinguished in captions.
 */
export const KMIT_GROUPS: GroupDef[] = [
  { id: 'T1', name: 'Entrance & Gate Row', color: '#92400E', pattern: 'solid', tier: 'T1', tileIndices: [1, 3] },
  { id: 'T2', name: 'Corridors & Class Block', color: '#38BDF8', pattern: 'stripes', tier: 'T2', tileIndices: [6, 8, 9] },
  { id: 'T3', name: 'Lecture & Faculty Wing', color: '#EC4899', pattern: 'dots', tier: 'T3', tileIndices: [11, 13, 14] },
  { id: 'T4', name: 'Code & Computer Labs', color: '#F97316', pattern: 'checks', tier: 'T4', tileIndices: [16, 18, 19] },
  { id: 'T5', name: 'Playgrounds & Green Quad', color: '#EF4444', pattern: 'waves', tier: 'T5', tileIndices: [21, 23, 24] },
  { id: 'T6', name: 'Library & Clubs Hub', color: '#EAB308', pattern: 'zigzag', tier: 'T6', tileIndices: [26, 27, 29] },
  { id: 'T7', name: 'Fests & Auditorium', color: '#22C55E', pattern: 'grid', tier: 'T7', tileIndices: [31, 32, 34] },
  { id: 'T8', name: 'Canteen & Main Campus', color: '#7C3AED', pattern: 'diamonds', tier: 'T8', tileIndices: [37, 39] },
];

export const KMIT_TILES: Tile[] = [
  { index: 0, kind: 'start', name: 'Main Gate Check-In' },
  { index: 1, kind: 'property', name: 'Gate Lane', tier: 'T1', group: 'T1', price: 60 },
  { index: 2, kind: 'card', name: 'Notice Board', deck: 'chance', flags: ['kmit_space:notice_board'] },
  { index: 3, kind: 'property', name: 'Main Entrance', tier: 'T1', group: 'T1', price: 60, isLastInTier: true },
  { index: 4, kind: 'tax', name: 'Surprise Internal', amount: 150, flags: ['kmit_space:surprise_internal'] },
  { index: 5, kind: 'transport', name: 'Metro Shuttle', price: 200 },
  { index: 6, kind: 'property', name: 'Audi Corridor', tier: 'T2', group: 'T2', price: 100 },
  { index: 7, kind: 'card', name: 'Campus Chaos', deck: 'chance', flags: ['kmit_space:campus_chaos'] },
  { index: 8, kind: 'property', name: 'Resting Lawn', tier: 'T2', group: 'T2', price: 100 },
  { index: 9, kind: 'property', name: 'Academic Block B', tier: 'T2', group: 'T2', price: 120, isLastInTier: true },

  { index: 10, kind: 'jail', name: 'Detention Hall' },
  { index: 11, kind: 'property', name: 'Seminar Hall 1', tier: 'T3', group: 'T3', price: 140 },
  { index: 12, kind: 'utility', name: 'Wi-Fi Server', price: 150 },
  { index: 13, kind: 'property', name: 'Classroom Wing', tier: 'T3', group: 'T3', price: 140 },
  { index: 14, kind: 'property', name: 'Staff Room', tier: 'T3', group: 'T3', price: 160, isLastInTier: true },
  { index: 15, kind: 'transport', name: 'Audi Stair Rush', price: 200 },
  { index: 16, kind: 'property', name: 'Coding Lab 1', tier: 'T4', group: 'T4', price: 180 },
  { index: 17, kind: 'card', name: 'Attendance Alert', deck: 'chest', flags: ['kmit_space:attendance_shortage'] },
  { index: 18, kind: 'property', name: 'AI & Data Lab', tier: 'T4', group: 'T4', price: 180 },
  { index: 19, kind: 'property', name: 'Hackathon Hall', tier: 'T4', group: 'T4', price: 200, isLastInTier: true },

  { index: 20, kind: 'freeParking', name: 'Unexpected Holiday' },
  { index: 21, kind: 'property', name: 'Football Ground', tier: 'T5', group: 'T5', price: 220 },
  { index: 22, kind: 'card', name: 'Lab Trouble', deck: 'chance', flags: ['kmit_space:lab_trouble'] },
  { index: 23, kind: 'property', name: 'Basketball Court', tier: 'T5', group: 'T5', price: 220 },
  { index: 24, kind: 'property', name: 'Green Quad', tier: 'T5', group: 'T5', price: 240, isLastInTier: true },
  { index: 25, kind: 'transport', name: 'Campus Walkway', price: 200 },
  { index: 26, kind: 'property', name: 'Central Library', tier: 'T6', group: 'T6', price: 260 },
  { index: 27, kind: 'property', name: 'E-Library Bay', tier: 'T6', group: 'T6', price: 260 },
  { index: 28, kind: 'utility', name: 'Power Backup', price: 150 },
  { index: 29, kind: 'property', name: 'Clubs Arena', tier: 'T6', group: 'T6', price: 280, isLastInTier: true },

  { index: 30, kind: 'goToJail', name: 'No ID Detention' },
  { index: 31, kind: 'property', name: 'Prakalp Expo', tier: 'T7', group: 'T7', price: 300 },
  { index: 32, kind: 'property', name: 'Main Auditorium', tier: 'T7', group: 'T7', price: 300 },
  { index: 33, kind: 'card', name: 'Admin Office', deck: 'chest', flags: ['kmit_space:admin_office'] },
  { index: 34, kind: 'property', name: 'Saanjh Stage', tier: 'T7', group: 'T7', price: 320, isLastInTier: true },
  { index: 35, kind: 'transport', name: 'Back-Gate Auto', price: 200 },
  { index: 36, kind: 'card', name: 'Deadline Panic', deck: 'chance', flags: ['kmit_space:assignment_deadline'] },
  { index: 37, kind: 'property', name: 'KMIT Canteen', tier: 'T8', group: 'T8', price: 350, flags: ['kmit_canteen'] },
  { index: 38, kind: 'tax', name: 'Lucky Escape', amount: 100, flags: ['kmit_space:lucky_escape'] },
  { index: 39, kind: 'property', name: 'Main Campus', tier: 'T8', group: 'T8', price: 400, isLastInTier: true },
];
