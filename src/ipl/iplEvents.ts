export type IplEventCategory = 'matchday' | 'auction' | 'powerplay';
export type IplEventTone = 'positive' | 'negative' | 'neutral' | 'gold';

export interface IplEventDef {
  id: string;
  category: IplEventCategory;
  tone: IplEventTone;
  headline: string;
  title: string;
  description: string;
  weight: number;
  effect:
    | { kind: 'cash'; amount: number }
    | { kind: 'powerplay_rent'; multiplier: number; uses: number }
    | { kind: 'buy_discount'; discountPct: number; uses: number }
    | { kind: 'penalty_shield'; charges: number }
    | { kind: 'pass_go_bonus'; amount: number }
    | { kind: 'group_bonus'; perGroup: number; fallback: number }
    | { kind: 'matchday_banner'; label: string; multiplier: number; rounds: number };
}

export const IPL_EVENTS: IplEventDef[] = [
  // ── Match Day Events ────────────────────────────────────────────────────────
  {
    id: 'MD_WIN_MATCH',
    category: 'matchday',
    tone: 'positive',
    headline: 'MATCH DAY WIN',
    title: 'Franchise Victory!',
    description: 'Your squad clinched a clinical win under the floodlights.',
    weight: 10,
    effect: { kind: 'cash', amount: 120 },
  },
  {
    id: 'MD_LOSE_MATCH',
    category: 'matchday',
    tone: 'negative',
    headline: 'MATCH DAY LOSS',
    title: 'Tough Defeat',
    description: 'A late collapse cost your franchise match-day operating expenses.',
    weight: 8,
    effect: { kind: 'cash', amount: -60 },
  },
  {
    id: 'MD_HALF_CENTURY',
    category: 'matchday',
    tone: 'positive',
    headline: 'FIFTY UP!',
    title: 'Blistering Half-Century',
    description: 'Your opener smashed a 28-ball fifty to ignite the stadium.',
    weight: 9,
    effect: { kind: 'cash', amount: 100 },
  },
  {
    id: 'MD_CENTURY',
    category: 'matchday',
    tone: 'gold',
    headline: 'CENTURY!',
    title: 'Match-Winning Ton',
    description: 'A commanding hundred brings roaring sponsorship bonuses.',
    weight: 5,
    effect: { kind: 'cash', amount: 180 },
  },
  {
    id: 'MD_FIVE_WICKET',
    category: 'matchday',
    tone: 'positive',
    headline: '5-WICKET HAUL',
    title: 'Strike Bowler Masterclass',
    description: 'Your pace spearhead tore through the middle order with 5 wickets!',
    weight: 6,
    effect: { kind: 'cash', amount: 150 },
  },
  {
    id: 'MD_SUPER_OVER',
    category: 'matchday',
    tone: 'gold',
    headline: 'SUPER OVER!',
    title: 'Last-Ball Super Over Win',
    description: 'Nerves of steel in the Super Over! Gate receipts surge.',
    weight: 5,
    effect: { kind: 'cash', amount: 175 },
  },
  {
    id: 'MD_RAIN_DELAY',
    category: 'matchday',
    tone: 'negative',
    headline: 'RAIN INTERRUPTION',
    title: 'DLS Overs Reduced',
    description: 'Covers on the pitch! Refunded hospitality costs trim your purse.',
    weight: 8,
    effect: { kind: 'cash', amount: -50 },
  },
  {
    id: 'MD_PLAYOFF_QUALIFY',
    category: 'matchday',
    tone: 'positive',
    headline: 'PLAYOFFS!',
    title: 'Qualified for Playoffs',
    description: 'Top-four finish secured! Tournament prize share credited.',
    weight: 4,
    effect: { kind: 'cash', amount: 160 },
  },
  {
    id: 'MD_REACH_FINAL',
    category: 'matchday',
    tone: 'gold',
    headline: 'FINALIST!',
    title: 'Ticket to the IPL Final',
    description: 'Qualifier 1 victory books your seat in the grand finale!',
    weight: 3,
    effect: { kind: 'cash', amount: 200 },
  },
  {
    id: 'MD_CHAMPIONSHIP',
    category: 'matchday',
    tone: 'gold',
    headline: 'CHAMPIONS!',
    title: 'Trophy Lifted!',
    description: 'Confetti falls across the stadium as your franchise lifts the trophy!',
    weight: 2,
    effect: { kind: 'cash', amount: 250 },
  },
  {
    id: 'MD_PLAYOFF_FEVER',
    category: 'matchday',
    tone: 'gold',
    headline: 'PLAYOFF FEVER',
    title: 'Prime-Time Viewership Surge',
    description: 'Stadium rents across the league increase by 25% for 2 rounds.',
    weight: 4,
    effect: { kind: 'matchday_banner', label: 'Playoff Fever', multiplier: 1.25, rounds: 2 },
  },

  // ── IPL Auction Events ──────────────────────────────────────────────────────
  {
    id: 'AUC_WINNING_BID',
    category: 'auction',
    tone: 'positive',
    headline: 'HAMMER DOWN!',
    title: 'Winning Auction Bid',
    description: 'You outsmarted rival tables and landed a high-impact all-rounder.',
    weight: 7,
    effect: { kind: 'cash', amount: 140 },
  },
  {
    id: 'AUC_BIDDING_WAR',
    category: 'auction',
    tone: 'negative',
    headline: 'BIDDING WAR',
    title: 'Paddle Fever Penalty',
    description: 'A fierce bidding war stretched your franchise purse.',
    weight: 7,
    effect: { kind: 'cash', amount: -90 },
  },
  {
    id: 'AUC_UNSOLD_LOSS',
    category: 'auction',
    tone: 'negative',
    headline: 'AUCTION MISS',
    title: 'Scouting Overrun',
    description: 'Missed target at the table; scouting & analytics costs incurred.',
    weight: 7,
    effect: { kind: 'cash', amount: -50 },
  },
  {
    id: 'AUC_SMART_BARGAIN',
    category: 'auction',
    tone: 'positive',
    headline: 'SMART BARGAIN',
    title: '25% Next Property Discount',
    description: 'Uncapped gem signed! Your next unowned property purchase is 25% off.',
    weight: 6,
    effect: { kind: 'buy_discount', discountPct: 25, uses: 1 },
  },
  {
    id: 'AUC_STAR_SIGNING',
    category: 'auction',
    tone: 'gold',
    headline: 'MARQUEE SIGNING',
    title: 'Star Player Acquisition',
    description: 'Crowd magnet signed! Your next eligible rent collection is doubled.',
    weight: 5,
    effect: { kind: 'powerplay_rent', multiplier: 2, uses: 1 },
  },
  {
    id: 'AUC_BUDGET_OVERRUN',
    category: 'auction',
    tone: 'negative',
    headline: 'PURSE SQUEEZE',
    title: 'Auction Budget Overrun',
    description: 'Overseas player replacement fee deducted from your balance.',
    weight: 6,
    effect: { kind: 'cash', amount: -100 },
  },
  {
    id: 'AUC_BUDGET_BOOST',
    category: 'auction',
    tone: 'positive',
    headline: 'PURSE BOOST',
    title: 'Franchise Budget Boost',
    description: 'Co-owners injected fresh capital ahead of the mini-auction.',
    weight: 6,
    effect: { kind: 'cash', amount: 150 },
  },

  // ── Powerplay Events ────────────────────────────────────────────────────────
  {
    id: 'PP_DOUBLE_RENT',
    category: 'powerplay',
    tone: 'gold',
    headline: 'POWERPLAY ×2',
    title: 'Powerplay Rent Surge',
    description: 'Fielding restrictions on! Your next eligible rent collection is doubled.',
    weight: 7,
    effect: { kind: 'powerplay_rent', multiplier: 2, uses: 1 },
  },
  {
    id: 'PP_DISCOUNT_BUY',
    category: 'powerplay',
    tone: 'positive',
    headline: 'POWERPLAY DEAL',
    title: '20% Acquisition Discount',
    description: 'Fast start! Enjoy 20% off your next eligible property purchase.',
    weight: 7,
    effect: { kind: 'buy_discount', discountPct: 20, uses: 1 },
  },
  {
    id: 'PP_GROUP_SYNERGY',
    category: 'powerplay',
    tone: 'positive',
    headline: 'TEAM SYNERGY',
    title: 'Franchise Group Bonus',
    description: 'Earn ₹100 per completed property group you control (min ₹60).',
    weight: 6,
    effect: { kind: 'group_bonus', perGroup: 100, fallback: 60 },
  },
  {
    id: 'PP_FEE_WAIVER',
    category: 'powerplay',
    tone: 'positive',
    headline: 'FREE HIT!',
    title: 'One-Time Fee Waiver',
    description: 'Free Hit awarded! Your next board tax is completely waived.',
    weight: 6,
    effect: { kind: 'penalty_shield', charges: 1 },
  },
  {
    id: 'PP_OPENER_BONUS',
    category: 'powerplay',
    tone: 'positive',
    headline: 'SEASON OPENER +',
    title: 'Gate Revenue Boost',
    description: 'Collect an extra ₹100 the next time you pass Season Opener (GO).',
    weight: 6,
    effect: { kind: 'pass_go_bonus', amount: 100 },
  },
];

export const IPL_EVENT_MAP: Record<string, IplEventDef> = Object.fromEntries(
  IPL_EVENTS.map((e) => [e.id, e])
);
