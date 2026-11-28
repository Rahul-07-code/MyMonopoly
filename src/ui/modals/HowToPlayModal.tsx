import { useState } from 'react';
import {
  ArrowRightLeft,
  BookOpen,
  Building2,
  Dices,
  Gavel,
  Lock,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { MAP_LIST } from '../../data/maps';
import type { MapId } from '../../engine/types';
import { useGameStore } from '../../store/gameStore';
import { useUiStore } from '../../store/uiStore';
import { ModalShell } from './ModalShell';

interface MapRulebookEntry {
  theme: string;
  objective: string;
  specialSpaces: string[];
  mapEvents: string[];
  specialCards: string[];
  bonusesAndPenalties: string[];
  rentAndOwnership: string[];
  restrictions: string[];
  winAndModifiers: string[];
}

const MAP_RULEBOOKS: Record<MapId, MapRulebookEntry> = {
  metros: {
    theme: 'Global Metropolises — iconic world capitals from Lagos and Cairo to Tokyo, New York, and Dubai.',
    objective: 'Build property monopolies across 8 international tiers, construct Houses & Hotels, and outlast all rival tycoons.',
    specialSpaces: [
      'START (GO): Collect your salary when passing or landing.',
      '4 International Air Hubs (Atlantic, Pacific, Equator, Polar): Transport spaces scaling from 25 to 200.',
      'Power Grid & Water Works: Utility spaces charging 4× or 10× dice roll.',
      'Detention & Go To Jail: Standard detention rules.',
    ],
    mapEvents: [
      'Classic deterministic turn loop with no random global weather or chaos overrides.',
    ],
    specialCards: [
      'Frequent Flyer: Advance to nearest Air Hub with free rent.',
      'Currency Swing / Market Correction: Gain or pay 10% of cash (min 20, max 150).',
      'Trade Fair: Collect 30 per tile in your largest owned color group.',
      'City Upgrade Grant: Build 1 free structure level on an eligible property.',
    ],
    bonusesAndPenalties: [
      'Port Fees: Pay 25 per Air Hub owned.',
      'Tax spaces: Income Tax (200) and Luxury Tax (100).',
    ],
    rentAndOwnership: [
      'Owning a full color group doubles unimproved base rent (when Double Rent Full Set is enabled) and unlocks House/Hotel building.',
    ],
    restrictions: ['Open to all players with no map-specific entry restrictions.'],
    winAndModifiers: ['Last solvent player wins, or highest net worth if a Round Limit is enabled.'],
  },
  india: {
    theme: 'Indian Tech & Heritage — journey from Varanasi & Jaipur to Bengaluru, Hyderabad, Delhi, and Mumbai.',
    objective: 'Acquire heritage cities, metro hubs, and the Mumbai–Ahmedabad Bullet Train while navigating Startup Booms and Monsoon Taxes.',
    specialSpaces: [
      'Gateway (GO): Collect ₹200 salary when passing.',
      'Metro Hubs (Delhi, Hyderabad, Bengaluru) + Bullet Train: Pay ₹50 at an owned Hub to Fast-Travel to another Hub once per turn.',
      'Coastal (Monsoon-flagged) properties: Affected by Monsoon Tax events.',
    ],
    mapEvents: [
      'Every 5th round (if no global event is active), the market rolls either a Startup Boom (40%) or Monsoon Tax (40%).',
      'Startup Boom (3 rounds): Selected T6 or T7 group earns ×1.5 rent and ₹50 buy grant per tile.',
      'Monsoon Tax (2 rounds): Coastal owners pay ₹15/tile + ₹10/level upkeep, and coastal rent drops by 25%.',
    ],
    specialCards: [
      'Startup Funding Round: Collect ₹100 (+₹50 bonus during Startup Boom).',
      'Flood Relief: Collect ₹20 per Monsoon-flagged tile owned.',
      'Metro Pass: Advance to nearest Transit Hub with free rent.',
    ],
    bonusesAndPenalties: [
      'Bullet Train charges 1.5× standard transport rent.',
      'GST Payment (₹200) and Luxury Cess (₹100).',
    ],
    rentAndOwnership: [
      'Office Floors (up to 4) and Tech Parks (level 5) follow even-build Monopoly rules.',
    ],
    restrictions: ['Open to all players with no entry restrictions.'],
    winAndModifiers: ['Active Startup Boom and Monsoon Tax modifiers display as live badges in the top HUD.'],
  },
  neotokyo: {
    theme: 'Cyberpunk Neo-Tokyo — 32-tile high-speed Maglev grid with Hack Nodes and corporate sectors.',
    objective: 'Control Neon Districts and Maglev Lines while deploying tactical Hacks to freeze or siphon rival revenue.',
    specialSpaces: [
      'Power On (GO): Collect salary on pass.',
      'Hack Nodes (Special Spaces): Landing lets you pay a fee to deploy a Freeze or Siphon hack against a rival.',
      'Maglev Lines A–D: High-speed transport network.',
      'Net Event Deck: Uses a single Net Event deck (no Community Chest deck on this map).',
    ],
    mapEvents: [
      'Freeze Hack: Freezes a target property/group for 2 rounds so it collects ¥0 rent.',
      'Siphon Hack: Redirects 30% of a target’s next rent collection to the hacker.',
    ],
    specialCards: [
      'Firewall (Holdable): Automatically blocks 1 incoming hack against you.',
      'Zero-Day Exploit: Run 1 free hack immediately (fee waived).',
      'Power Surge / Neon Festival: Pay ¥20 or gain ¥25 per Neon structure level.',
    ],
    bonusesAndPenalties: [
      'Data Breach (-¥100) and Crypto Windfall (+¥150).',
    ],
    rentAndOwnership: [
      '32-tile compact board with 6 property groups (T1–T6) for faster, sharper matches.',
    ],
    restrictions: ['Open to all players. Single Net Event card deck.'],
    winAndModifiers: ['Active Freeze and Siphon hacks are shown in the HUD and cleared automatically when rounds expire.'],
  },
  island: {
    theme: 'Island Resort — 36-tile tropical archipelago connected by 4 Ferry Docks.',
    objective: 'Develop beaches, lagoons, and overwater suites while capitalizing on Peak Season and Resort Crowd multipliers.',
    specialSpaces: [
      'Harbor Arrival (GO): Collect $200 salary on pass.',
      '4 Ferry Docks (North, East, South, West): Transport spaces across the archipelago.',
      'Volcano Ridge, Marina Royale, Coral Bay & Royal Atoll zones.',
    ],
    mapEvents: [
      'Peak Season: Triggered dynamically when players crowd a zone, boosting that group’s rent.',
      'Zone Crowd Tracking: Landing in a zone updates recent visitor activity.',
    ],
    specialCards: [
      'Island Hopping: Choose any tile within 6 spaces ahead to move to.',
      'Tourism Boom / Beach Party: Collect $25 or $20 per player in your current zone.',
      'Hurricane Warning: Pay $20 per Bungalow and $100 per Resort.',
    ],
    bonusesAndPenalties: [
      'Cruise Ship Arrives: Advance to nearest Ferry Dock with free rent.',
      'Lucky Catch (+$120) and Lost Luggage (-$50).',
    ],
    rentAndOwnership: [
      '36-tile layout with Bungalows (1–4) and Grand Resorts (level 5).',
    ],
    restrictions: ['Open to all players.'],
    winAndModifiers: ['Active Peak Season zones display in the HUD with remaining round counters.'],
  },
  'kmitians-only': {
    theme: 'KMITIANS-ONLY — satirical KMIT Narayanguda campus edition where timetables are fictional and chaos is guaranteed.',
    objective: 'Survive Surprise Internals, Lab Trouble, and Admin Circulars while acquiring campus blocks, labs, and the KMIT Canteen.',
    specialSpaces: [
      'Campus Gate (GO): 35% chance of a campus chaos event when passing.',
      'Surprise Internal, Campus Chaos, Lab Trouble, Notice Board, Lucky Escape: Dedicated KMIT chaos spaces.',
      'Unexpected Holiday (Free Parking): 50% chance of a festive holiday bonus or Lucky Escape shield.',
      'Detention Hall: Campus Jail.',
    ],
    mapEvents: [
      '32 Chaos Events across Academic, Admin, and Campus categories.',
      'Every 3rd round triggers a campus-wide Circular / Timetable / Server Down event.',
      'Doubles Chaos Spark: 28% chance of chaos when rolling doubles onto a property.',
    ],
    specialCards: [
      'Campus Chaos & Admin Circular decks.',
      'Marks Not Updated: Freezes rent on a target tile to ₹0 for a limited duration.',
      'Attendance Shortage & Canteen Hike/Discount.',
    ],
    bonusesAndPenalties: [
      'Lucky Escape shields can block negative campus penalties.',
      'Rent multipliers (e.g. Exam Surge) temporarily scale board rents.',
    ],
    rentAndOwnership: [
      '40-tile board with Project Desks (1–4) and Center of Excellence (level 5).',
    ],
    restrictions: ['Open access — no roll-number gate required to create or join rooms.'],
    winAndModifiers: ['Chaos Mode banner displays live urgent notices; active freezes and multipliers appear in the HUD.'],
  },
  'ipl-cricket-universe': {
    theme: 'IPL Cricket Universe — manage cricket franchises, iconic stadiums, broadcasting deals, and Match Day drama.',
    objective: 'Build a championship cricket portfolio across 8 tiers of grounds, stadiums, and IPL franchises.',
    specialSpaces: [
      'Season Opener (GO): Collect ₹200 salary (plus any active Season Opener Gate Bonus).',
      'Dugout (Jail) & Match Suspension (Go To Jail): Standard detention rules.',
      'Fan Zone (Free Parking): 50% chance to trigger a celebratory Match Day or Powerplay event.',
      'Broadcasting & Tournament Rights (Star Sports, Sony LIV, JioCinema, ICC Deal): Transport spaces.',
      'Stadium Power Grid & Broadcast Tower: Utility spaces.',
    ],
    mapEvents: [
      'Match Day Events: Franchise Win (+₹120), Loss (-₹60), Half-Century (+₹100), Century (+₹180), 5-Wicket Haul (+₹150), Super Over (+₹175), Playoff Fever (×1.25 rent for 2 rounds).',
      'IPL Auction Events: Winning Bid (+₹140), Bidding War (-₹90), Smart Bargain (25% off next property), Star Signing (×2 next rent).',
      'Powerplay Events: Powerplay ×2 next rent, 20% acquisition discount, Team Synergy group bonus, Free Hit shield, Season Opener +₹100.',
      'Every 3rd round triggers a league-wide Match Day or Auction update.',
    ],
    specialCards: [
      'IPL Chance (14 cards): WHAT A SIX! (+₹200), SUPER OVER (+₹150), SPONSORSHIP DEAL (+₹180), FREE REVIEW (DRS) Jail card, STADIUM UPGRADE GRANT.',
      'Team Community (10 cards): FAN SUPPORT (+₹150), TICKET SALES RECORD (+₹200), MERCHANDISE BOOM, STADIUM MAINTENANCE.',
    ],
    bonusesAndPenalties: [
      'Free Hit Shield: Automatically waives 1 board tax or negative IPL cash penalty.',
      'Powerplay Buy Discount: Applies 20% or 25% off your next unowned property purchase and expires after 1 use.',
    ],
    rentAndOwnership: [
      '40-tile board with Box Suites (1–4) and Championship Pavilions (level 5).',
      'Powerplay ×2 rent boost applies once to your next eligible rent collection, then expires.',
    ],
    restrictions: ['Open to all players. Server-authoritative RNG with event deduplication.'],
    winAndModifiers: ['Active Playoff Fever multipliers and IPL Season badge display in the HUD.'],
  },
};

export function HowToPlayModal() {
  const activeModal = useUiStore((s) => s.activeModal);
  const closeModal = useUiStore((s) => s.closeModal);
  const currentMapId = useGameStore((s) => s.gameState?.map ?? 'metros');
  const [selectedMapId, setSelectedMapId] = useState<MapId>(currentMapId);

  if (activeModal !== 'howToPlay') return null;

  const selectedMap = MAP_LIST.find((m) => m.id === selectedMapId) ?? MAP_LIST[0];
  const rulebook = MAP_RULEBOOKS[selectedMap.id];

  const generalSections = [
    {
      icon: Dices,
      title: 'Roll & Expand',
      body: 'Roll two dice from the center of the board on your turn to move clockwise. Passing START collects your salary. Rolling doubles grants another turn — three doubles in a row sends you to Detention.',
    },
    {
      icon: Building2,
      title: 'Own Full Sets & Build',
      body: 'Buy unowned properties you land on. Owning every property in a color group doubles unimproved rent and unlocks building structures evenly up to level 5.',
    },
    {
      icon: Gavel,
      title: 'Live Auctions',
      body: 'If you decline to buy a property (and Auctions are enabled), all solvent players can bid live. Highest bidder wins the deed.',
    },
    {
      icon: ArrowRightLeft,
      title: 'Anytime Trading',
      body: 'Propose, counter, accept, or reject trades of cash, unimproved properties, and Jail cards at any time — even when it is not your turn.',
    },
    {
      icon: Lock,
      title: 'Detention & Mortgages',
      body: 'Escape Detention by rolling doubles within 3 tries, paying the fine, or using a Jail card. Mortgage unimproved properties to raise cash.',
    },
    {
      icon: Wifi,
      title: 'Online & LAN Multiplayer',
      body: 'Create a room and share the 6-character Room Code or invite link. If you accidentally refresh or drop, use Rejoin Previous Game to restore your exact seat.',
    },
  ];

  return (
    <ModalShell
      title="How to Play & Map Rulebooks"
      subtitle="Core property-trading rules + dedicated rulebooks for all 6 maps"
      onClose={closeModal}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-6">
        <section className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-500">
            Core Monopoly Rules
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {generalSections.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.title} className="flex gap-3 rounded-xl bg-stone-50 p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-stone-900">{s.title}</h4>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-stone-600">{s.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-3 border-t border-stone-200 pt-4" data-testid="map-rulebook-section">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-amber-600" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
              Map Rulebook (Select a Map)
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Map rulebooks">
            {MAP_LIST.map((m) => {
              const active = m.id === selectedMap.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`rulebook-tab-${m.id}`}
                  onClick={() => setSelectedMapId(m.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? 'border-stone-900 bg-stone-900 text-white shadow-2xs'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {m.name}
                </button>
              );
            })}
          </div>

          <div
            data-testid={`rulebook-content-${selectedMap.id}`}
            className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
              <div>
                <h4 className="text-sm font-extrabold text-stone-900">{selectedMap.name}</h4>
                <p className="text-[11px] text-stone-600">{rulebook.theme}</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-stone-700 border border-stone-200">
                <Sparkles className="h-3 w-3 text-amber-500" />
                {selectedMap.tileCount} spaces · {selectedMap.currency}{selectedMap.defaultStartingCash} start
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <RuleList title="Objective" items={[rulebook.objective]} />
              <RuleList title="Special Spaces" items={rulebook.specialSpaces} />
              <RuleList title="Map-Specific Events" items={rulebook.mapEvents} />
              <RuleList title="Special Cards" items={rulebook.specialCards} />
              <RuleList title="Bonuses & Penalties" items={rulebook.bonusesAndPenalties} />
              <RuleList title="Property Ownership & Rent" items={rulebook.rentAndOwnership} />
              <RuleList title="Restrictions" items={rulebook.restrictions} />
              <RuleList title="Win Conditions & Modifiers" items={rulebook.winAndModifiers} />
            </div>
          </div>
        </section>
      </div>
    </ModalShell>
  );
}

function RuleList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-stone-200/80 bg-white p-3">
      <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wide text-stone-800">
        {title}
      </div>
      <ul className="space-y-1 text-[11px] leading-relaxed text-stone-600 list-disc pl-4">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
