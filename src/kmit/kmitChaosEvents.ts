export type KmitChaosCategory = 'academic' | 'campus' | 'admin' | 'chaos';
export type KmitChaosTone = 'positive' | 'negative' | 'neutral' | 'wild';

export type KmitChaosEffect =
  | { type: 'pay'; amount: number }
  | { type: 'gain'; amount: number }
  | { type: 'randomRangeCash'; minDelta: number; maxDelta: number } // positive or negative
  | { type: 'loseTurn' }
  | { type: 'extraRoll' }
  | { type: 'shuffleTurnOrder' }
  | { type: 'moveRelative'; steps: number }
  | { type: 'moveToTile'; tileIndex: number; collectSalary: boolean }
  | { type: 'grantShield'; count: number }
  | { type: 'rentSurge'; factor: number; roundsLeft: number }
  | { type: 'freezeRandomTile'; roundsLeft: number }
  | { type: 'doubleTrouble' }
  | { type: 'revaluationGamble'; fee: number; bonus: number }
  | { type: 'collectEach'; amount: number }
  | { type: 'payEach'; amount: number };

export interface KmitChaosEventDef {
  id: string;
  category: KmitChaosCategory;
  tone: KmitChaosTone;
  headline: string;
  title: string;
  description: string;
  effect: KmitChaosEffect;
  /** Space tag when event belongs primarily to a dedicated KMIT board space */
  spaceTag?:
    | 'notice_board'
    | 'surprise_internal'
    | 'campus_chaos'
    | 'attendance_shortage'
    | 'lab_trouble'
    | 'admin_office'
    | 'assignment_deadline'
    | 'lucky_escape'
    | 'canteen';
}

export const KMIT_CHAOS_EVENTS: KmitChaosEventDef[] = [
  // ── Academic Chaos (10) ─────────────────────────────────────────────────────
  {
    id: 'ACAD_SURPRISE_INTERNAL',
    category: 'academic',
    tone: 'negative',
    headline: 'URGENT NOTICE!',
    title: 'Surprise Internal',
    description: 'Your internal exam was rescheduled to right now. Emergency printout & stationery rush costs ₹150.',
    effect: { type: 'pay', amount: 150 },
    spaceTag: 'surprise_internal',
  },
  {
    id: 'ACAD_ASSIGNMENT_DEADLINE',
    category: 'academic',
    tone: 'negative',
    headline: 'SUBMISSION ALERT!',
    title: 'Assignment Deadline',
    description: '11:59 PM portal closed at 11:58 PM! Late submission spiral & printouts cost ₹120.',
    effect: { type: 'pay', amount: 120 },
    spaceTag: 'assignment_deadline',
  },
  {
    id: 'ACAD_RECORD_SUBMISSION',
    category: 'academic',
    tone: 'negative',
    headline: 'LAB RECORD CHECK',
    title: 'Record Submission',
    description: 'Margin lines were 2mm off. Re-binding & observation sheets cost ₹90.',
    effect: { type: 'pay', amount: 90 },
    spaceTag: 'assignment_deadline',
  },
  {
    id: 'ACAD_LAB_EXAM',
    category: 'academic',
    tone: 'negative',
    headline: 'EXTERNAL LAB',
    title: 'Practical Lab Exam',
    description: 'Your code compiled yesterday but crashed today. External viva survival kit costs ₹110.',
    effect: { type: 'pay', amount: 110 },
    spaceTag: 'lab_trouble',
  },
  {
    id: 'ACAD_SURPRISE_VIVA',
    category: 'academic',
    tone: 'wild',
    headline: 'POP VIVA!',
    title: 'Surprise Viva',
    description: 'You guessed the time complexity correctly—or blanked out completely! Random swing (-₹120 to +₹180).',
    effect: { type: 'randomRangeCash', minDelta: -120, maxDelta: 180 },
    spaceTag: 'surprise_internal',
  },
  {
    id: 'ACAD_ATTENDANCE_SHORTAGE',
    category: 'academic',
    tone: 'negative',
    headline: 'PORTAL RED ALERT!',
    title: 'Attendance Shortage (74.2%)',
    description: 'Condone fee triggered for missing 8 AM classes! Pay ₹160.',
    effect: { type: 'pay', amount: 160 },
    spaceTag: 'attendance_shortage',
  },
  {
    id: 'ACAD_TIMETABLE_CHANGED',
    category: 'academic',
    tone: 'neutral',
    headline: 'TIMETABLE REVISION v9',
    title: 'Timetable Changed',
    description: 'Your timetable was revised again! Upcoming player turn order gets shuffled immediately.',
    effect: { type: 'shuffleTurnOrder' },
    spaceTag: 'notice_board',
  },
  {
    id: 'ACAD_EXAM_POSTPONED',
    category: 'academic',
    tone: 'positive',
    headline: 'MASS CELEBRATION!',
    title: 'Exam Postponed',
    description: 'Mid-exam pushed back by a week! Instant relief coffee refund of +₹125.',
    effect: { type: 'gain', amount: 125 },
    spaceTag: 'notice_board',
  },
  {
    id: 'ACAD_MARKS_NOT_UPDATED',
    category: 'academic',
    tone: 'wild',
    headline: 'PORTAL GLITCH',
    title: 'Marks Not Updated',
    description: 'Portal froze a campus record! One random property collects ₹0 rent for 2 rounds.',
    effect: { type: 'freezeRandomTile', roundsLeft: 2 },
    spaceTag: 'admin_office',
  },
  {
    id: 'ACAD_REVALUATION',
    category: 'academic',
    tone: 'wild',
    headline: 'REVALUATIONGAMBIT',
    title: 'Revaluation Lottery',
    description: 'Spend ₹60 on revaluation—either pocket a +₹180 merit bump or lose the fee!',
    effect: { type: 'revaluationGamble', fee: 60, bonus: 180 },
  },

  // ── Campus Chaos (9) ────────────────────────────────────────────────────────
  {
    id: 'CAMP_CANTEEN_HIKE',
    category: 'campus',
    tone: 'negative',
    headline: 'CANTEEN MENU UPDATE',
    title: 'Canteen Price Hike',
    description: 'Samosa & Irani Chai combo surged during break rush! Pay ₹80.',
    effect: { type: 'pay', amount: 80 },
    spaceTag: 'canteen',
  },
  {
    id: 'CAMP_CANTEEN_DISCOUNT',
    category: 'campus',
    tone: 'positive',
    headline: 'FEST SPECIAL!',
    title: 'Canteen Discount',
    description: 'Friend treated the whole table at KMIT Canteen! Receive +₹110.',
    effect: { type: 'gain', amount: 110 },
    spaceTag: 'canteen',
  },
  {
    id: 'CAMP_SYSTEMS_DOWN',
    category: 'campus',
    tone: 'negative',
    headline: 'BLUE SCREEN IN LAB',
    title: 'Lab Systems Not Working',
    description: 'OS crashed mid-compile and reboot took an eternity. Lose your next roll!',
    effect: { type: 'loseTurn' },
    spaceTag: 'lab_trouble',
  },
  {
    id: 'CAMP_UNEXPECTED_HOLIDAY',
    category: 'campus',
    tone: 'positive',
    headline: 'OFFICIAL WHATSAPP BUZZ',
    title: 'Unexpected Holiday!',
    description: 'Surprise campus holiday declared! Collect +₹150 travel savings.',
    effect: { type: 'gain', amount: 150 },
  },
  {
    id: 'CAMP_CLASSROOM_CHANGED',
    category: 'campus',
    tone: 'neutral',
    headline: 'ROOM SHIFTED LAST MINUTE',
    title: 'Classroom Changed',
    description: 'Lecture moved across blocks just as bell rang! Sprint ahead 4 spaces.',
    effect: { type: 'moveRelative', steps: 4 },
  },
  {
    id: 'CAMP_COLLEGE_EVENT',
    category: 'campus',
    tone: 'positive',
    headline: 'PRAKALP & FEST BUZZ',
    title: 'Campus Event Prize',
    description: 'Your squad placed in the coding sprint! Collect +₹140.',
    effect: { type: 'gain', amount: 140 },
  },
  {
    id: 'CAMP_MAINTENANCE',
    category: 'campus',
    tone: 'negative',
    headline: 'DETOUR BARRICADE',
    title: 'Campus Maintenance',
    description: 'Fresh paint & corridor detour forced a long walk. Pay ₹70 snacks recovery.',
    effect: { type: 'pay', amount: 70 },
  },
  {
    id: 'CAMP_LOST_ID',
    category: 'campus',
    tone: 'negative',
    headline: 'GATE SECURITY CHECK!',
    title: 'Lost ID Card',
    description: 'Forgot lanyard in the auto! Duplicate KMIT ID card charge: pay ₹100.',
    effect: { type: 'pay', amount: 100 },
  },
  {
    id: 'CAMP_HACKATHON_BOOST',
    category: 'campus',
    tone: 'positive',
    headline: 'EXTRA LAB SLOT',
    title: '24h Hackathon Overtime',
    description: 'Found leftover pizza & caffeine boost! Get a Bonus Dice Roll this turn.',
    effect: { type: 'extraRoll' },
  },

  // ── Administrative Chaos (7) ────────────────────────────────────────────────
  {
    id: 'ADMIN_CIRCULAR_RELEASED',
    category: 'admin',
    tone: 'wild',
    headline: 'NEW CIRCULAR RELEASED',
    title: 'Circular Surge (×1.5 Rent)',
    description: 'A sudden administrative circular raises all campus property rents ×1.5 for 2 rounds!',
    effect: { type: 'rentSurge', factor: 1.5, roundsLeft: 2 },
    spaceTag: 'notice_board',
  },
  {
    id: 'ADMIN_SCHEDULE_RESCHEDULED',
    category: 'admin',
    tone: 'neutral',
    headline: 'SCHEDULE OVERHAUL',
    title: 'Schedule Rescheduled',
    description: 'Afternoon classes swapped with morning labs! Turn order is shuffled.',
    effect: { type: 'shuffleTurnOrder' },
    spaceTag: 'admin_office',
  },
  {
    id: 'ADMIN_PERMISSION_PENDING',
    category: 'admin',
    tone: 'negative',
    headline: 'SIGNATURES NEEDED',
    title: 'Permission Pending',
    description: 'Club event form bounced between 3 desks. Wait 1 turn while getting approval!',
    effect: { type: 'loseTurn' },
    spaceTag: 'admin_office',
  },
  {
    id: 'ADMIN_SERVER_DOWN',
    category: 'admin',
    tone: 'wild',
    headline: 'PORTAL 503 ERROR',
    title: 'Campus Server Down',
    description: 'Attendance portal crashed mid-submission! Everyone collects +₹40 chaos rebate from Admin.',
    effect: { type: 'collectEach', amount: 40 },
    spaceTag: 'admin_office',
  },
  {
    id: 'ADMIN_FEE_REMINDER',
    category: 'admin',
    tone: 'negative',
    headline: 'DUE TOMORROW!',
    title: 'Library & Bus Fee Reminder',
    description: 'Overdue book & miscellaneous fee pop-up! Pay ₹130.',
    effect: { type: 'pay', amount: 130 },
    spaceTag: 'admin_office',
  },
  {
    id: 'ADMIN_APPROVAL_RECEIVED',
    category: 'admin',
    tone: 'positive',
    headline: 'FINALLY SIGNED!',
    title: 'Approval Received',
    description: 'Your bonafide & club reimbursement was approved! Collect +₹160.',
    effect: { type: 'gain', amount: 160 },
    spaceTag: 'admin_office',
  },
  {
    id: 'ADMIN_FORM_REJECTED',
    category: 'admin',
    tone: 'negative',
    headline: 'MISSING PHOTO!',
    title: 'Form Rejected',
    description: 'Wrong photo background on scholarship form! Pay ₹85 re-application print costs.',
    effect: { type: 'pay', amount: 85 },
    spaceTag: 'admin_office',
  },

  // ── Absolute Chaos (6) ──────────────────────────────────────────────────────
  {
    id: 'CHAOS_WRONG_CLASSROOM',
    category: 'chaos',
    tone: 'neutral',
    headline: 'WRONG BLOCK ALERT',
    title: 'Wrong Classroom!',
    description: 'Sat in CSE-C for 20 minutes before realizing you belong in Main Auditorium. Teleported there!',
    effect: { type: 'moveToTile', tileIndex: 32, collectSalary: false },
  },
  {
    id: 'CHAOS_DOUBLE_TROUBLE',
    category: 'chaos',
    tone: 'wild',
    headline: 'DOUBLE CHAOS!',
    title: 'Double Trouble',
    description: 'Because one disaster was not enough—two campus chaos events trigger back-to-back!',
    effect: { type: 'doubleTrouble' },
    spaceTag: 'campus_chaos',
  },
  {
    id: 'CHAOS_LUCKY_ESCAPE',
    category: 'chaos',
    tone: 'positive',
    headline: 'PURE LUCK!',
    title: 'Lucky Escape Shield',
    description: 'Faculty left early and security waved you past! Gain 1 Penalty Shield against the next Chaos fine.',
    effect: { type: 'grantShield', count: 1 },
    spaceTag: 'lucky_escape',
  },
  {
    id: 'CHAOS_RANDOM_INSPECTION',
    category: 'chaos',
    tone: 'wild',
    headline: 'SURPRISE AUDIT',
    title: 'Random Corridor Inspection',
    description: 'Full uniform & ID check! Compliant students win a treat, others pay a fine (-₹90 to +₹130).',
    effect: { type: 'randomRangeCash', minDelta: -90, maxDelta: 130 },
  },
  {
    id: 'CHAOS_CLASS_TREAT',
    category: 'chaos',
    tone: 'negative',
    headline: 'BIRTHDAY EXPOSED!',
    title: 'Unexpected Canteen Treat',
    description: 'Someone leaked your birthday in the batch group! Pay every active player ₹35 at the Canteen.',
    effect: { type: 'payEach', amount: 35 },
    spaceTag: 'canteen',
  },
  {
    id: 'CHAOS_BUNK_JACKPOT',
    category: 'chaos',
    tone: 'positive',
    headline: 'MASS BUNK SUCCESS',
    title: 'Cancelled Lecture Windfall',
    description: 'Last hour lab cancelled! Everyone else owes you ₹30 for chai & snacks.',
    effect: { type: 'collectEach', amount: 30 },
  },
];

export const KMIT_CHAOS_EVENT_MAP = new Map<string, KmitChaosEventDef>(
  KMIT_CHAOS_EVENTS.map((ev) => [ev.id, ev])
);
