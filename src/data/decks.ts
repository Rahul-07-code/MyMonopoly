import type { CardDef, DeckId, MapId } from '../engine/types';
import { ALL_IPL_CARDS, IPL_CHANCE_CARDS, IPL_COMMUNITY_CARDS } from '../ipl/iplCards';
import { IPL_MAP_ID } from '../ipl/iplTheme';

// Section 8.1 Base Chance Deck
export const BASE_CHANCE_CARDS: CardDef[] = [
  { id: 'C01', deck: 'chance', title: 'Advance to START', text: 'Advance directly to START and collect your salary.', effect: { type: 'moveTo', tileIndex: 0, collectSalary: true } },
  { id: 'C02', deck: 'chance', title: 'Flagship Destination', text: 'Advance to the highest-priced property on the board. Collect salary if you pass START.', effect: { type: 'moveToHighest', collectSalary: true } },
  { id: 'C03', deck: 'chance', title: 'Express Transit', text: 'Advance to the nearest Transport. If owned, pay double rent; if unowned, you may buy it.', effect: { type: 'moveNearest', kind: 'transport', multiplier: 2 } },
  { id: 'C04', deck: 'chance', title: 'Rapid Connection', text: 'Advance to the nearest Transport. If owned, pay double rent; if unowned, you may buy it.', effect: { type: 'moveNearest', kind: 'transport', multiplier: 2 } },
  { id: 'C05', deck: 'chance', title: 'Grid Inspection', text: 'Advance to the nearest Utility. If owned, pay 10× a fresh dice roll; if unowned, you may buy it.', effect: { type: 'moveNearest', kind: 'utility', multiplier: 10 } },
  { id: 'C06', deck: 'chance', title: 'Bank Dividend', text: 'The Bank pays you a dividend of 50.', effect: { type: 'gain', amount: 50 } },
  { id: 'C07', deck: 'chance', title: 'Get Out of Jail Free', text: 'Keep this card until needed or traded to exit detention free of charge.', effect: { type: 'hold', kind: 'gooj' } },
  { id: 'C08', deck: 'chance', title: 'Detour Back', text: 'Go back 3 spaces and resolve the tile you land on.', effect: { type: 'moveBack', steps: 3 } },
  { id: 'C09', deck: 'chance', title: 'Direct Detention', text: 'Go directly to Detention. Do not pass START and do not collect salary.', effect: { type: 'goToJail' } },
  { id: 'C10', deck: 'chance', title: 'General Repairs', text: 'Make repairs on all properties: pay 25 per structure level and 100 per level-5 structure.', effect: { type: 'repairs', perLevel: 25, perHotel: 100 } },
  { id: 'C11', deck: 'chance', title: 'Speeding Fine', text: 'Pay a speeding fine of 15.', effect: { type: 'pay', amount: 15 } },
  { id: 'C12', deck: 'chance', title: 'First Hub Excursion', text: 'Take a trip to the first Transport on the board. Collect salary if you pass START.', effect: { type: 'moveToFirstTransport', collectSalary: true } },
  { id: 'C13', deck: 'chance', title: 'Elected Chair', text: 'You have been elected board chair. Pay each other player 50.', effect: { type: 'payEach', amount: 50 } },
  { id: 'C14', deck: 'chance', title: 'Investment Matures', text: 'Your property bond matures. Collect 150.', effect: { type: 'gain', amount: 150 } },
  { id: 'C15', deck: 'chance', title: 'Design Contest Winner', text: 'You won an urban design contest. Collect 100.', effect: { type: 'gain', amount: 100 } },
  { id: 'C16', deck: 'chance', title: 'Rest Stop', text: 'Advance directly to Free Parking.', effect: { type: 'moveToFreeParking' } },
];

// Section 8.1 Base Chest Deck
export const BASE_CHEST_CARDS: CardDef[] = [
  { id: 'H01', deck: 'chest', title: 'Advance to START', text: 'Advance directly to START and collect your salary.', effect: { type: 'moveTo', tileIndex: 0, collectSalary: true } },
  { id: 'H02', deck: 'chest', title: 'Bank Error in Your Favor', text: 'Audit correction in your favor. Collect 200.', effect: { type: 'gain', amount: 200 } },
  { id: 'H03', deck: 'chest', title: 'Medical Fee', text: 'Pay a clinic bill of 50.', effect: { type: 'pay', amount: 50 } },
  { id: 'H04', deck: 'chest', title: 'Stock Sale', text: 'From sale of shares, collect 50.', effect: { type: 'gain', amount: 50 } },
  { id: 'H05', deck: 'chest', title: 'Get Out of Jail Free', text: 'Keep this card until needed or traded to exit detention free of charge.', effect: { type: 'hold', kind: 'gooj' } },
  { id: 'H06', deck: 'chest', title: 'Direct Detention', text: 'Go directly to Detention. Do not pass START and do not collect salary.', effect: { type: 'goToJail' } },
  { id: 'H07', deck: 'chest', title: 'Holiday Fund Matures', text: 'Your seasonal fund matures. Collect 100.', effect: { type: 'gain', amount: 100 } },
  { id: 'H08', deck: 'chest', title: 'Tax Refund', text: 'Collect a tax rebate of 20.', effect: { type: 'gain', amount: 20 } },
  { id: 'H09', deck: 'chest', title: 'Celebration', text: 'It is your celebration day. Collect 10 from every other player.', effect: { type: 'collectEach', amount: 10 } },
  { id: 'H10', deck: 'chest', title: 'Policy Matures', text: 'Your endowment policy matures. Collect 100.', effect: { type: 'gain', amount: 100 } },
  { id: 'H11', deck: 'chest', title: 'Hospital Fees', text: 'Pay hospital fees of 100.', effect: { type: 'pay', amount: 100 } },
  { id: 'H12', deck: 'chest', title: 'Tuition Fees', text: 'Pay academy tuition fees of 50.', effect: { type: 'pay', amount: 50 } },
  { id: 'H13', deck: 'chest', title: 'Consultancy Fee', text: 'Receive 25 for advisory services.', effect: { type: 'gain', amount: 25 } },
  { id: 'H14', deck: 'chest', title: 'Street Maintenance', text: 'Assessed for street repairs: pay 40 per structure level and 115 per level-5 structure.', effect: { type: 'repairs', perLevel: 40, perHotel: 115 } },
  { id: 'H15', deck: 'chest', title: 'Civic Award', text: 'Second prize in a civic showcase. Collect 10.', effect: { type: 'gain', amount: 10 } },
  { id: 'H16', deck: 'chest', title: 'Estate Grant', text: 'You receive an estate inheritance of 100.', effect: { type: 'gain', amount: 100 } },
];

// Section 8.2 Map-Specific Cards (added to Chance / Net Event deck)
export const MAP_SPECIFIC_CARDS: CardDef[] = [
  // Map 1: Global Metros
  { id: 'M1_01', deck: 'chance', maps: ['metros'], title: 'Frequent Flyer', text: 'Advance to the nearest Transport; pay no rent if owned by another player.', effect: { type: 'moveNearest', kind: 'transport', freeRent: true } },
  { id: 'M1_02', deck: 'chance', maps: ['metros'], title: 'Currency Swing', text: 'Favorable exchange rate! Collect 10% of your cash (min 20, max 150).', effect: { type: 'scaled', metric: 'cashPctGain', factor: 0.1, min: 20, max: 150 } },
  { id: 'M1_03', deck: 'chance', maps: ['metros'], title: 'Port Fees', text: 'Pay 25 for every Transport hub you own.', effect: { type: 'scaled', metric: 'transportsPay', factor: 25 } },
  { id: 'M1_04', deck: 'chance', maps: ['metros'], title: 'Trade Fair', text: 'Collect 30 per tile in your largest owned color group.', effect: { type: 'scaled', metric: 'largestGroupGain', factor: 30 } },
  { id: 'M1_05', deck: 'chance', maps: ['metros'], title: 'Market Correction', text: 'Market dip! Pay 10% of your cash (min 20, max 150).', effect: { type: 'scaled', metric: 'cashPctPay', factor: 0.1, min: 20, max: 150 } },
  { id: 'M1_06', deck: 'chance', maps: ['metros'], title: 'City Upgrade Grant', text: 'Build one structure level free on an eligible tile; if none, collect 50.', effect: { type: 'freeLevel', fallbackCash: 50 } },

  // Map 2: India Circuit
  { id: 'M2_01', deck: 'chance', maps: ['india'], title: 'Startup Funding Round', text: 'Collect ₹100, plus ₹50 bonus if Startup Boom is active.', effect: { type: 'gain', amount: 100, boomBonus: 50 } },
  { id: 'M2_02', deck: 'chance', maps: ['india'], title: 'Flood Relief', text: 'Collect ₹20 for every Monsoon-flagged tile you own.', effect: { type: 'scaled', metric: 'monsoonGain', factor: 20 } },
  { id: 'M2_03', deck: 'chance', maps: ['india'], title: 'Metro Pass', text: 'Advance to the nearest Transit Hub; pay no rent.', effect: { type: 'moveNearest', kind: 'transport', freeRent: true } },
  { id: 'M2_04', deck: 'chance', maps: ['india'], title: 'Cricket Final', text: 'Collect ₹15 from every other player for watch-party tickets.', effect: { type: 'collectEach', amount: 15 } },
  { id: 'M2_05', deck: 'chance', maps: ['india'], title: 'Festival Season', text: 'Collect ₹10 for every property you own.', effect: { type: 'scaled', metric: 'ownedPropsGain', factor: 10 } },
  { id: 'M2_06', deck: 'chance', maps: ['india'], title: 'Fuel Price Hike', text: 'Pay ₹20 for every Transport hub you own.', effect: { type: 'scaled', metric: 'transportsPay', factor: 20 } },
  { id: 'M2_07', deck: 'chance', maps: ['india'], title: 'Heritage Grant', text: 'Cultural preservation reward. Collect ₹75.', effect: { type: 'gain', amount: 75 } },

  // Map 3: Neo-Tokyo (Net Event)
  { id: 'M3_01', deck: 'chance', maps: ['neotokyo'], title: 'Firewall', text: 'Keep this card. Automatically blocks one incoming hack against you, then is discarded.', effect: { type: 'hold', kind: 'firewall' } },
  { id: 'M3_02', deck: 'chance', maps: ['neotokyo'], title: 'Data Breach', text: 'Security incident costs you ¥100.', effect: { type: 'pay', amount: 100 } },
  { id: 'M3_03', deck: 'chance', maps: ['neotokyo'], title: 'Crypto Windfall', text: 'Smart contract payout! Collect ¥150.', effect: { type: 'gain', amount: 150 } },
  { id: 'M3_04', deck: 'chance', maps: ['neotokyo'], title: 'Power Surge', text: 'Pay ¥20 per Neon structure level on your tiles.', effect: { type: 'scaled', metric: 'neonPay', factor: 20 } },
  { id: 'M3_05', deck: 'chance', maps: ['neotokyo'], title: 'Drone Delivery', text: 'Advance to the nearest Maglev Line; pay no rent.', effect: { type: 'moveNearest', kind: 'transport', freeRent: true } },
  { id: 'M3_06', deck: 'chance', maps: ['neotokyo'], title: 'System Reboot', text: 'Advance to Power On (START) and collect your salary.', effect: { type: 'moveTo', tileIndex: 0, collectSalary: true } },
  { id: 'M3_07', deck: 'chance', maps: ['neotokyo'], title: 'Zero-Day Exploit', text: 'Run one free hack immediately (fee waived); if no valid target, collect ¥50.', effect: { type: 'freeHack', fallbackCash: 50 } },
  { id: 'M3_08', deck: 'chance', maps: ['neotokyo'], title: 'Neon Festival', text: 'Collect ¥25 per Neon structure level on your tiles (max ¥200).', effect: { type: 'scaled', metric: 'neonGain', factor: 25, max: 200 } },

  // Map 4: Island Resort
  { id: 'M4_01', deck: 'chance', maps: ['island'], title: 'Cruise Ship Arrives', text: 'Advance to the nearest Ferry Dock; pay no rent.', effect: { type: 'moveNearest', kind: 'transport', freeRent: true } },
  { id: 'M4_02', deck: 'chance', maps: ['island'], title: 'Hurricane Warning', text: 'Storm reinforcement: pay $20 per Bungalow level and $100 per Resort.', effect: { type: 'repairs', perLevel: 20, perHotel: 100 } },
  { id: 'M4_03', deck: 'chance', maps: ['island'], title: 'Tourism Boom', text: 'Collect $25 per other player in your current zone (minimum $25).', effect: { type: 'scaled', metric: 'zoneCrowdGain', factor: 25, min: 25 } },
  { id: 'M4_04', deck: 'chance', maps: ['island'], title: 'Lost Luggage', text: 'Replace gear at the pier shop. Pay $50.', effect: { type: 'pay', amount: 50 } },
  { id: 'M4_05', deck: 'chance', maps: ['island'], title: 'Beach Party', text: 'Collect $20 from each other player standing in your current zone.', effect: { type: 'collectEach', amount: 20, zoneOnly: true } },
  { id: 'M4_06', deck: 'chance', maps: ['island'], title: 'Island Hopping', text: 'Advance to any tile of your choice within 6 spaces ahead.', effect: { type: 'islandHop', maxSteps: 6 } },
  { id: 'M4_07', deck: 'chance', maps: ['island'], title: 'Lucky Catch', text: 'Prize deep-sea charter! Collect $120.', effect: { type: 'gain', amount: 120 } },
];

const ALL_CARDS_MAP = new Map<string, CardDef>();
for (const c of [...BASE_CHANCE_CARDS, ...BASE_CHEST_CARDS, ...MAP_SPECIFIC_CARDS, ...ALL_IPL_CARDS]) {
  ALL_CARDS_MAP.set(c.id, c);
}

export function getCardById(id: string): CardDef | undefined {
  return ALL_CARDS_MAP.get(id);
}

export function getDeckCardIdsForMap(mapId: MapId, deck: DeckId): string[] {
  if (mapId === IPL_MAP_ID) {
    return deck === 'chest'
      ? IPL_COMMUNITY_CARDS.map((c) => c.id)
      : IPL_CHANCE_CARDS.map((c) => c.id);
  }
  if (deck === 'chest') {
    if (mapId === 'neotokyo') return [];
    return BASE_CHEST_CARDS.map((c) => c.id);
  }
  const base = BASE_CHANCE_CARDS.map((c) => c.id);
  const specific = MAP_SPECIFIC_CARDS.filter((c) => c.maps?.includes(mapId)).map((c) => c.id);
  return [...base, ...specific];
}
