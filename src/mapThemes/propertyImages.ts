import { KMIT_PROPERTY_IMAGES } from '../kmit/kmitImageAssets';
import { IPL_PROPERTY_IMAGES } from '../ipl/iplImageAssets';
import type { PropertyImageEntry } from './types';

function makeKey(mapId: string, tileIndex: number): string {
  return `${mapId}:${tileIndex}`;
}

const ENTRIES: PropertyImageEntry[] = [
  // ── Global Metros ────────────────────────────────────────────────────────────
  { mapId: 'metros', tileIndex: 1, title: 'Lagos', locationLabel: 'Lagos, Nigeria', landmarkCaption: 'Lekki-Ikoyi Link Bridge & Lagoon Skyline', imagePath: '/assets/themes/metros/1-lagos.jpg' },
  { mapId: 'metros', tileIndex: 3, title: 'Cairo', locationLabel: 'Giza · Cairo, Egypt', landmarkCaption: 'Great Pyramids of Giza', imagePath: '/assets/themes/metros/3-cairo.jpg' },
  { mapId: 'metros', tileIndex: 5, title: 'Atlantic Air Hub', locationLabel: 'North Atlantic Corridor', landmarkCaption: 'International Long-Haul Terminal', imagePath: '/assets/themes/metros/5-atlantic-air.jpg' },
  { mapId: 'metros', tileIndex: 6, title: 'Bangkok', locationLabel: 'Bangkok, Thailand', landmarkCaption: 'Wat Arun Temple of Dawn on the Chao Phraya', imagePath: '/assets/themes/metros/6-bangkok.jpg' },
  { mapId: 'metros', tileIndex: 8, title: 'Mexico City', locationLabel: 'Mexico City, Mexico', landmarkCaption: 'Palacio de Bellas Artes Historic Center', imagePath: '/assets/themes/metros/8-mexico-city.jpg' },
  { mapId: 'metros', tileIndex: 9, title: 'Istanbul', locationLabel: 'Istanbul, Turkey', landmarkCaption: 'Hagia Sophia & Historic Peninsula', imagePath: '/assets/themes/metros/9-istanbul.jpg' },
  { mapId: 'metros', tileIndex: 11, title: 'São Paulo', locationLabel: 'São Paulo, Brazil', landmarkCaption: 'Octávio Frias de Oliveira Cable-Stayed Bridge', imagePath: '/assets/themes/metros/11-sao-paulo.jpg' },
  { mapId: 'metros', tileIndex: 12, title: 'Power Grid', locationLabel: 'International Energy Network', landmarkCaption: 'High-Voltage Transmission Substation', imagePath: '/assets/themes/metros/12-power-grid.jpg' },
  { mapId: 'metros', tileIndex: 13, title: 'Madrid', locationLabel: 'Madrid, Spain', landmarkCaption: 'Gran Vía & Metropolis Landmark', imagePath: '/assets/themes/metros/13-madrid.jpg' },
  { mapId: 'metros', tileIndex: 14, title: 'Toronto', locationLabel: 'Toronto, Canada', landmarkCaption: 'CN Tower & Lake Ontario Skyline', imagePath: '/assets/themes/metros/14-toronto.jpg' },
  { mapId: 'metros', tileIndex: 15, title: 'Pacific Air Hub', locationLabel: 'Pacific Rim Gateway', landmarkCaption: 'Trans-Pacific Aviation Concourse', imagePath: '/assets/themes/metros/15-pacific-air.jpg' },
  { mapId: 'metros', tileIndex: 16, title: 'Mumbai', locationLabel: 'Mumbai, India', landmarkCaption: 'Bandra–Worli Sea Link & Arabian Sea', imagePath: '/assets/themes/metros/16-mumbai.jpg' },
  { mapId: 'metros', tileIndex: 18, title: 'Seoul', locationLabel: 'Seoul, South Korea', landmarkCaption: 'Gyeongbokgung Royal Palace & Mountains', imagePath: '/assets/themes/metros/18-seoul.jpg' },
  { mapId: 'metros', tileIndex: 19, title: 'Berlin', locationLabel: 'Berlin, Germany', landmarkCaption: 'Brandenburg Gate Neoclassical Monument', imagePath: '/assets/themes/metros/19-berlin.jpg' },
  { mapId: 'metros', tileIndex: 21, title: 'Sydney', locationLabel: 'Sydney, Australia', landmarkCaption: 'Sydney Opera House & Harbour', imagePath: '/assets/themes/metros/21-sydney.jpg' },
  { mapId: 'metros', tileIndex: 23, title: 'Los Angeles', locationLabel: 'California, USA', landmarkCaption: 'Downtown Los Angeles Financial Skyline', imagePath: '/assets/themes/metros/23-los-angeles.jpg' },
  { mapId: 'metros', tileIndex: 24, title: 'Paris', locationLabel: 'Paris, France', landmarkCaption: 'Eiffel Tower & Champ de Mars', imagePath: '/assets/themes/metros/24-paris.jpg' },
  { mapId: 'metros', tileIndex: 25, title: 'Equator Air Hub', locationLabel: 'Southeast Asia Hub', landmarkCaption: 'Jewel Changi Aviation Complex', imagePath: '/assets/themes/metros/25-equator-air.jpg' },
  { mapId: 'metros', tileIndex: 26, title: 'Singapore', locationLabel: 'Singapore', landmarkCaption: 'Marina Bay Waterfront & Integrated Skyline', imagePath: '/assets/themes/metros/26-singapore.jpg' },
  { mapId: 'metros', tileIndex: 27, title: 'Hong Kong', locationLabel: 'Hong Kong', landmarkCaption: 'Victoria Harbour High-Rise Panorama', imagePath: '/assets/themes/metros/27-hong-kong.jpg' },
  { mapId: 'metros', tileIndex: 28, title: 'Water Works', locationLabel: 'Metropolitan Hydro Utility', landmarkCaption: 'Hydroelectric Dam & Reservoir Infrastructure', imagePath: '/assets/themes/metros/28-water-works.jpg' },
  { mapId: 'metros', tileIndex: 29, title: 'London', locationLabel: 'London, United Kingdom', landmarkCaption: 'Tower Bridge over the River Thames', imagePath: '/assets/themes/metros/29-london.jpg' },
  { mapId: 'metros', tileIndex: 31, title: 'Shanghai', locationLabel: 'Shanghai, China', landmarkCaption: 'Lujiazui Pudong Financial Skyline', imagePath: '/assets/themes/metros/31-shanghai.jpg' },
  { mapId: 'metros', tileIndex: 32, title: 'San Francisco', locationLabel: 'California, USA', landmarkCaption: 'Golden Gate Bridge over San Francisco Bay', imagePath: '/assets/themes/metros/32-san-francisco.jpg' },
  { mapId: 'metros', tileIndex: 34, title: 'Tokyo', locationLabel: 'Tokyo, Japan', landmarkCaption: 'Shibuya Crossing Urban Metropolis', imagePath: '/assets/themes/metros/34-tokyo.jpg' },
  { mapId: 'metros', tileIndex: 35, title: 'Polar Air Hub', locationLabel: 'Northern Polar Route', landmarkCaption: 'Nordic International Transit Hub', imagePath: '/assets/themes/metros/35-polar-air.jpg' },
  { mapId: 'metros', tileIndex: 37, title: 'New York', locationLabel: 'New York, USA', landmarkCaption: 'Empire State Building & Midtown Manhattan', imagePath: '/assets/themes/metros/37-new-york.jpg' },
  { mapId: 'metros', tileIndex: 39, title: 'Dubai', locationLabel: 'Dubai, UAE', landmarkCaption: 'Burj Khalifa & Downtown Boulevard', imagePath: '/assets/themes/metros/39-dubai.jpg' },

  // ── Indian Tech & Heritage ───────────────────────────────────────────────────
  { mapId: 'india', tileIndex: 1, title: 'Varanasi', locationLabel: 'Uttar Pradesh, India', landmarkCaption: 'Dashashwamedh Ghat on the Ganga', imagePath: '/assets/themes/india/1-varanasi.jpg' },
  { mapId: 'india', tileIndex: 3, title: 'Madurai', locationLabel: 'Tamil Nadu, India', landmarkCaption: 'Meenakshi Amman Temple Gopurams', imagePath: '/assets/themes/india/3-madurai.jpg' },
  { mapId: 'india', tileIndex: 5, title: 'Delhi Metro Hub', locationLabel: 'NCR Rapid Transit, India', landmarkCaption: 'Delhi Metro Elevated Rail Corridor', imagePath: '/assets/themes/india/5-delhi-metro.jpg' },
  { mapId: 'india', tileIndex: 6, title: 'Lucknow', locationLabel: 'Uttar Pradesh, India', landmarkCaption: 'Bara Imambara & Nawabi Architecture', imagePath: '/assets/themes/india/6-lucknow.jpg' },
  { mapId: 'india', tileIndex: 8, title: 'Indore', locationLabel: 'Madhya Pradesh, India', landmarkCaption: 'Historic Rajwada Palace Courtyard', imagePath: '/assets/themes/india/8-indore.jpg' },
  { mapId: 'india', tileIndex: 9, title: 'Bhubaneswar', locationLabel: 'Odisha, India', landmarkCaption: 'Lingaraja Temple Kalinga Architecture', imagePath: '/assets/themes/india/9-bhubaneswar.jpg' },
  { mapId: 'india', tileIndex: 11, title: 'Jaipur', locationLabel: 'Rajasthan, India', landmarkCaption: 'Hawa Mahal Palace of Winds', imagePath: '/assets/themes/india/11-jaipur.jpg' },
  { mapId: 'india', tileIndex: 12, title: 'Power Grid', locationLabel: 'National Energy Grid, India', landmarkCaption: 'Bhadla Solar Power Park Infrastructure', imagePath: '/assets/themes/india/12-power-grid.jpg' },
  { mapId: 'india', tileIndex: 13, title: 'Chandigarh', locationLabel: 'Chandigarh, India', landmarkCaption: 'Open Hand Monument · Capitol Complex', imagePath: '/assets/themes/india/13-chandigarh.jpg' },
  { mapId: 'india', tileIndex: 14, title: 'Nagpur', locationLabel: 'Maharashtra, India', landmarkCaption: 'Deekshabhoomi Stupa Landmark', imagePath: '/assets/themes/india/14-nagpur.jpg' },
  { mapId: 'india', tileIndex: 15, title: 'Hyderabad Metro Hub', locationLabel: 'Telangana, India', landmarkCaption: 'Hyderabad Elevated Metro Transit', imagePath: '/assets/themes/india/15-hyderabad-metro.jpg' },
  { mapId: 'india', tileIndex: 16, title: 'Visakhapatnam', locationLabel: 'Andhra Pradesh, India', landmarkCaption: 'Visakhapatnam Coastline & Harbor Bay', imagePath: '/assets/themes/india/16-visakhapatnam.jpg' },
  { mapId: 'india', tileIndex: 18, title: 'Kochi', locationLabel: 'Kerala, India', landmarkCaption: 'Fort Kochi Chinese Fishing Nets', imagePath: '/assets/themes/india/18-kochi.jpg' },
  { mapId: 'india', tileIndex: 19, title: 'Coimbatore', locationLabel: 'Tamil Nadu, India', landmarkCaption: 'Marudhamalai Hill Temple & Western Ghats', imagePath: '/assets/themes/india/19-coimbatore.jpg' },
  { mapId: 'india', tileIndex: 21, title: 'Ahmedabad', locationLabel: 'Gujarat, India', landmarkCaption: 'Sabarmati Riverfront & Cityscape', imagePath: '/assets/themes/india/21-ahmedabad.jpg' },
  { mapId: 'india', tileIndex: 23, title: 'Pune', locationLabel: 'Maharashtra, India', landmarkCaption: 'Shaniwar Wada Historic Fortification', imagePath: '/assets/themes/india/23-pune.jpg' },
  { mapId: 'india', tileIndex: 24, title: 'Kolkata', locationLabel: 'West Bengal, India', landmarkCaption: 'Victoria Memorial & Maidan Gardens', imagePath: '/assets/themes/india/24-kolkata.jpg' },
  { mapId: 'india', tileIndex: 25, title: 'Bengaluru Metro Hub', locationLabel: 'Karnataka, India', landmarkCaption: 'Namma Metro Urban Rail Line', imagePath: '/assets/themes/india/25-bengaluru-metro.jpg' },
  { mapId: 'india', tileIndex: 26, title: 'Noida', locationLabel: 'Uttar Pradesh · NCR, India', landmarkCaption: 'Noida Expressway Commercial District', imagePath: '/assets/themes/india/26-noida.jpg' },
  { mapId: 'india', tileIndex: 27, title: 'Gurugram', locationLabel: 'Haryana · NCR, India', landmarkCaption: 'DLF Cyber City Glass Towers', imagePath: '/assets/themes/india/27-gurugram.jpg' },
  { mapId: 'india', tileIndex: 28, title: 'Water Works', locationLabel: 'Narmada Water Utility, India', landmarkCaption: 'Sardar Sarovar Gravity Dam & Canal', imagePath: '/assets/themes/india/28-water-works.jpg' },
  { mapId: 'india', tileIndex: 29, title: 'Chennai', locationLabel: 'Tamil Nadu, India', landmarkCaption: 'Kapaleeshwarar Temple Mylapore', imagePath: '/assets/themes/india/29-chennai.jpg' },
  { mapId: 'india', tileIndex: 31, title: 'Hyderabad', locationLabel: 'Telangana, India', landmarkCaption: 'Charminar Heritage Monument', imagePath: '/assets/themes/india/31-hyderabad.jpg' },
  { mapId: 'india', tileIndex: 32, title: 'Bengaluru', locationLabel: 'Karnataka, India', landmarkCaption: 'Vidhana Soudha & Silicon Capital', imagePath: '/assets/themes/india/32-bengaluru.jpg' },
  { mapId: 'india', tileIndex: 34, title: 'Navi Mumbai', locationLabel: 'Maharashtra, India', landmarkCaption: 'Navi Mumbai Planned Waterfront Sector', imagePath: '/assets/themes/india/34-navi-mumbai.jpg' },
  { mapId: 'india', tileIndex: 35, title: 'Mumbai–Ahmedabad Bullet Train', locationLabel: 'Western High-Speed Corridor', landmarkCaption: 'E5 Shinkansen High-Speed Rail Technology', imagePath: '/assets/themes/india/35-bullet-train.jpg' },
  { mapId: 'india', tileIndex: 37, title: 'Delhi', locationLabel: 'New Delhi, India', landmarkCaption: 'India Gate Ceremonial Boulevard', imagePath: '/assets/themes/india/37-delhi.jpg' },
  { mapId: 'india', tileIndex: 39, title: 'Mumbai', locationLabel: 'Maharashtra, India', landmarkCaption: 'Gateway of India & Arabian Seafront', imagePath: '/assets/themes/india/39-mumbai.jpg' },

  // ── Cyberpunk Neo-Tokyo ──────────────────────────────────────────────────────
  { mapId: 'neotokyo', tileIndex: 1, title: 'Scrapyard Row', locationLabel: 'Sector A · Old Shinjuku, Neo-Tokyo', landmarkCaption: 'Lantern-Lit Industrial Alleys of Omoide Yokocho', imagePath: '/assets/themes/neotokyo/1-scrapyard-row.jpg' },
  { mapId: 'neotokyo', tileIndex: 3, title: 'Rust Alley', locationLabel: 'Sector A · Undergrid, Neo-Tokyo', landmarkCaption: 'Tight Neon Alleyways of Golden Gai', imagePath: '/assets/themes/neotokyo/3-rust-alley.jpg' },
  { mapId: 'neotokyo', tileIndex: 4, title: 'Maglev Line A', locationLabel: 'North High-Speed Tube', landmarkCaption: 'L0 Series Superconducting Maglev', imagePath: '/assets/themes/neotokyo/4-maglev-a.jpg' },
  { mapId: 'neotokyo', tileIndex: 5, title: 'Ramen Circuit', locationLabel: 'Sector B · Neon Food Row', landmarkCaption: 'Vibrant Canal Neon Billboards & Stalls', imagePath: '/assets/themes/neotokyo/5-ramen-circuit.jpg' },
  { mapId: 'neotokyo', tileIndex: 7, title: 'Arcade Strip', locationLabel: 'Sector B · Akihabara Grid', landmarkCaption: 'Akihabara Electric Town Neon Towers', imagePath: '/assets/themes/neotokyo/7-arcade-strip.jpg' },
  { mapId: 'neotokyo', tileIndex: 9, title: 'Cargo Net', locationLabel: 'Sector C · Tokyo Bay Docks', landmarkCaption: 'Automated Container Port Cranes', imagePath: '/assets/themes/neotokyo/9-cargo-net.jpg' },
  { mapId: 'neotokyo', tileIndex: 10, title: 'Fusion Reactor', locationLabel: 'Neo-Tokyo Energy Core', landmarkCaption: 'Tokamak Magnetic Fusion Chamber', imagePath: '/assets/themes/neotokyo/10-fusion-reactor.jpg' },
  { mapId: 'neotokyo', tileIndex: 11, title: 'Port Mainframe', locationLabel: 'Sector C · Odaiba Span', landmarkCaption: 'Illuminated Rainbow Bridge Bay Crossing', imagePath: '/assets/themes/neotokyo/11-port-mainframe.jpg' },
  { mapId: 'neotokyo', tileIndex: 12, title: 'Maglev Line B', locationLabel: 'Bayfront Transit Guideway', landmarkCaption: 'Automated Elevated Yurikamome Line', imagePath: '/assets/themes/neotokyo/12-maglev-b.jpg' },
  { mapId: 'neotokyo', tileIndex: 14, title: 'Cable Harbor', locationLabel: 'Sector C · Waterfront Island', landmarkCaption: 'Odaiba Futuristic Bayfront Architecture', imagePath: '/assets/themes/neotokyo/14-cable-harbor.jpg' },
  { mapId: 'neotokyo', tileIndex: 17, title: 'Synth Market', locationLabel: 'Sector D · Kabukicho Core', landmarkCaption: 'Kabukicho Illuminated Street Gate', imagePath: '/assets/themes/neotokyo/17-synth-market.jpg' },
  { mapId: 'neotokyo', tileIndex: 19, title: 'Chrome Plaza', locationLabel: 'Sector D · Central Glass Atrium', landmarkCaption: 'Tokyo International Forum Steel & Glass Spine', imagePath: '/assets/themes/neotokyo/19-chrome-plaza.jpg' },
  { mapId: 'neotokyo', tileIndex: 20, title: 'Maglev Line C', locationLabel: 'South Express Terminal', landmarkCaption: 'Next-Gen N700S Streamlined Express', imagePath: '/assets/themes/neotokyo/20-maglev-c.jpg' },
  { mapId: 'neotokyo', tileIndex: 21, title: 'Hologram Row', locationLabel: 'Sector E · Shibuya Sky Grid', landmarkCaption: 'Glowing LED Screens & Shibuya Crossing', imagePath: '/assets/themes/neotokyo/21-hologram-row.jpg' },
  { mapId: 'neotokyo', tileIndex: 23, title: 'Skybridge', locationLabel: 'Sector E · Roppongi Heights', landmarkCaption: 'Roppongi Hills Mori Tower Night Deck', imagePath: '/assets/themes/neotokyo/23-skybridge.jpg' },
  { mapId: 'neotokyo', tileIndex: 25, title: 'Aether Tower', locationLabel: 'Sector F · Sumida Spire', landmarkCaption: 'Tokyo Skytree Neon Illumination', imagePath: '/assets/themes/neotokyo/25-aether-tower.jpg' },
  { mapId: 'neotokyo', tileIndex: 26, title: 'Server Farm', locationLabel: 'Neural Data Vault', landmarkCaption: 'High-Density Server Compute Corridor', imagePath: '/assets/themes/neotokyo/26-server-farm.jpg' },
  { mapId: 'neotokyo', tileIndex: 27, title: 'Quantum Plaza', locationLabel: 'Sector F · Nishi-Shinjuku', landmarkCaption: 'Mode Gakuen Cocoon Tower Lattice', imagePath: '/assets/themes/neotokyo/27-quantum-plaza.jpg' },
  { mapId: 'neotokyo', tileIndex: 28, title: 'Maglev Line D', locationLabel: 'Apex Central Concourse', landmarkCaption: 'Illuminated Tokyo Central Terminal', imagePath: '/assets/themes/neotokyo/28-maglev-d.jpg' },
  { mapId: 'neotokyo', tileIndex: 30, title: 'Zenith Core', locationLabel: 'Sector G · Minato Beacon', landmarkCaption: 'Tokyo Tower Crimson Skyline Beacon', imagePath: '/assets/themes/neotokyo/30-zenith-core.jpg' },
  { mapId: 'neotokyo', tileIndex: 31, title: 'Omega Citadel', locationLabel: 'Sector G · Shinjuku Capitol', landmarkCaption: 'Tokyo Metropolitan Government Twin Towers', imagePath: '/assets/themes/neotokyo/31-omega-citadel.jpg' },

  // ── Island Resort Tycoon ─────────────────────────────────────────────────────
  { mapId: 'island', tileIndex: 1, title: 'Driftwood Cove', locationLabel: 'Sandy Shallows · South Shore', landmarkCaption: 'Weathered Coastal Driftwood & Tidal Cove', imagePath: '/assets/themes/island/1-driftwood-cove.jpg' },
  { mapId: 'island', tileIndex: 3, title: 'Tide Pool Beach', locationLabel: 'Sandy Shallows · Rocky Point', landmarkCaption: 'Crystal Marine Tide Pools Along the Shore', imagePath: '/assets/themes/island/3-tide-pool-beach.jpg' },
  { mapId: 'island', tileIndex: 4, title: 'Ferry Dock North', locationLabel: 'North Lagoon Pier', landmarkCaption: 'Turquoise Wooden Jetty Terminal', imagePath: '/assets/themes/island/4-ferry-north.jpg' },
  { mapId: 'island', tileIndex: 5, title: 'Snorkel Point', locationLabel: 'Coral Bay · Outer Reef', landmarkCaption: 'Vibrant Shallow Coral Reef Sanctuary', imagePath: '/assets/themes/island/5-snorkel-point.jpg' },
  { mapId: 'island', tileIndex: 7, title: 'Turtle Cove', locationLabel: 'Coral Bay · Protected Inlet', landmarkCaption: 'Green Sea Turtle in Clear Reef Waters', imagePath: '/assets/themes/island/7-turtle-cove.jpg' },
  { mapId: 'island', tileIndex: 8, title: 'Reef Lodge', locationLabel: 'Coral Bay · Lagoon Bluff', landmarkCaption: 'Limestone Cliff Lagoon Eco-Retreat', imagePath: '/assets/themes/island/8-reef-lodge.jpg' },
  { mapId: 'island', tileIndex: 10, title: 'Palm Villas', locationLabel: 'Palm Grove · West Crescent', landmarkCaption: 'Granite Boulders & Palm-Fringed Beach', imagePath: '/assets/themes/island/10-palm-villas.jpg' },
  { mapId: 'island', tileIndex: 11, title: 'Desalination Plant', locationLabel: 'Archipelago Fresh Water Utility', landmarkCaption: 'Coastal Reverse-Osmosis Desalination Plant', imagePath: '/assets/themes/island/11-desalination-plant.jpg' },
  { mapId: 'island', tileIndex: 12, title: 'Hammock Row', locationLabel: 'Palm Grove · Quiet Shore', landmarkCaption: 'Island Sands Framed by Leaning Palms', imagePath: '/assets/themes/island/12-hammock-row.jpg' },
  { mapId: 'island', tileIndex: 13, title: 'Coconut Court', locationLabel: 'Palm Grove · Coastal Grove', landmarkCaption: 'Lush Tropical Coconut Palm Shoreline', imagePath: '/assets/themes/island/13-coconut-court.jpg' },
  { mapId: 'island', tileIndex: 14, title: 'Ferry Dock East', locationLabel: 'East Tradewinds Crossing', landmarkCaption: 'Sailing Catamaran Shuttle Berth', imagePath: '/assets/themes/island/14-ferry-east.jpg' },
  { mapId: 'island', tileIndex: 15, title: 'Lagoon Spa', locationLabel: 'Lagoon Club · Horizon Deck', landmarkCaption: 'Oceanfront Infinity Pool Overlooking the Sea', imagePath: '/assets/themes/island/15-lagoon-spa.jpg' },
  { mapId: 'island', tileIndex: 17, title: 'Kayak Marina', locationLabel: 'Lagoon Club · Calm Inlet', landmarkCaption: 'Sea Kayaking Across Turquoise Shallows', imagePath: '/assets/themes/island/17-kayak-marina.jpg' },
  { mapId: 'island', tileIndex: 19, title: 'Sunset Pier', locationLabel: 'Lagoon Club · West Promenade', landmarkCaption: 'Golden Hour Over Ocean Boardwalk Pier', imagePath: '/assets/themes/island/19-sunset-pier.jpg' },
  { mapId: 'island', tileIndex: 21, title: 'Lava Lookout', locationLabel: 'Volcano Ridge · Basalt Rim', landmarkCaption: 'Volcanic Caldera & Basalt Coastal Cliffs', imagePath: '/assets/themes/island/21-lava-lookout.jpg' },
  { mapId: 'island', tileIndex: 22, title: 'Hot Springs', locationLabel: 'Volcano Ridge · Geothermal Valley', landmarkCaption: 'Steaming Mineral Thermal Pools', imagePath: '/assets/themes/island/22-hot-springs.jpg' },
  { mapId: 'island', tileIndex: 23, title: 'Ferry Dock South', locationLabel: 'South Harbor Basin', landmarkCaption: 'Sheltered Island Fishing & Ferry Harbor', imagePath: '/assets/themes/island/23-ferry-south.jpg' },
  { mapId: 'island', tileIndex: 24, title: 'Crater Camp', locationLabel: 'Volcano Ridge · Summit Lake', landmarkCaption: 'Emerald Volcanic Caldera Crater Lake', imagePath: '/assets/themes/island/24-crater-camp.jpg' },
  { mapId: 'island', tileIndex: 26, title: 'Yacht Harbor', locationLabel: 'Marina Royale · Deep Berth', landmarkCaption: 'Superyachts Moored in Coastal Marina', imagePath: '/assets/themes/island/26-yacht-harbor.jpg' },
  { mapId: 'island', tileIndex: 28, title: 'Dive Center', locationLabel: 'Marina Royale · Reef Dropoff', landmarkCaption: 'Deep-Water Scuba Exploration Reef', imagePath: '/assets/themes/island/28-dive-center.jpg' },
  { mapId: 'island', tileIndex: 29, title: 'Solar Farm', locationLabel: 'Island Clean Microgrid', landmarkCaption: 'Photovoltaic Solar Array Array', imagePath: '/assets/themes/island/29-solar-farm.jpg' },
  { mapId: 'island', tileIndex: 30, title: 'Regatta Club', locationLabel: 'Marina Royale · Open Sound', landmarkCaption: 'Coastal Regatta Yachts Under Sail', imagePath: '/assets/themes/island/30-regatta-club.jpg' },
  { mapId: 'island', tileIndex: 31, title: 'Ferry Dock West', locationLabel: 'West Express Berth', landmarkCaption: 'High-Speed Island Express Launch', imagePath: '/assets/themes/island/31-ferry-west.jpg' },
  { mapId: 'island', tileIndex: 33, title: 'Sky Bungalows', locationLabel: 'Royal Atoll · Cliffside Terrace', landmarkCaption: 'Whitewashed Cliffside Overlooking Blue Sea', imagePath: '/assets/themes/island/33-sky-bungalows.jpg' },
  { mapId: 'island', tileIndex: 34, title: 'Overwater Suites', locationLabel: 'Royal Atoll · Crystal Lagoon', landmarkCaption: 'Thatched Overwater Lagoon Suites', imagePath: '/assets/themes/island/34-overwater-suites.jpg' },
  { mapId: 'island', tileIndex: 35, title: 'Grand Atoll Resort', locationLabel: 'Royal Atoll · Flagship Sanctuary', landmarkCaption: 'Lush Volcanic Peaks & Atoll Resort Lagoon', imagePath: '/assets/themes/island/35-grand-atoll.jpg' },
];

export const ALL_MAP_PROPERTY_IMAGE_ENTRIES = [...ENTRIES, ...KMIT_PROPERTY_IMAGES, ...IPL_PROPERTY_IMAGES];

export const PROPERTY_IMAGES: Record<string, PropertyImageEntry> = Object.fromEntries(
  ALL_MAP_PROPERTY_IMAGE_ENTRIES.map((entry) => [makeKey(entry.mapId, entry.tileIndex), entry])
);

export const ALL_PROPERTY_IMAGE_ENTRIES = ENTRIES;
