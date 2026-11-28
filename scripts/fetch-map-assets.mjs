import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_THEMES_DIR = path.join(ROOT, 'public', 'assets', 'themes');
const OUT_ATTRIBUTIONS = path.join(ROOT, 'src', 'mapThemes', 'imageAttributions.ts');
const USER_AGENT = 'KMITCoonsBoardGame/1.0 (https://github.com/kmitcoons; media-fetch)';

/**
 * Curated targets: each entry lists an optional primary Wikipedia article title
 * plus one or more fallback Wikimedia Commons File search queries.
 */
const TARGETS = [
  // ── Shared Fallback ──────────────────────────────────────────────────────────
  {
    key: 'common/fallback',
    localRel: '/assets/themes/common/fallback.jpg',
    width: 960,
    wiki: 'Cityscape',
    commons: ['modern skyline sunset architecture landscape', 'panoramic city skyline twilight'],
  },

  // ── Map Backgrounds (4 wide landscape shots) ─────────────────────────────────
  {
    key: 'map/metros',
    localRel: '/assets/themes/maps/metros-bg.jpg',
    width: 1280,
    wiki: 'Manhattan',
    commons: ['Lower Manhattan skyline twilight panorama', 'New York City skyline sunset panoramic'],
  },
  {
    key: 'map/india',
    localRel: '/assets/themes/maps/india-bg.jpg',
    width: 1280,
    wiki: 'Taj_Mahal',
    commons: ['Taj Mahal sunrise reflection panoramic India', 'Udaipur Lake Pichola palace panoramic India'],
  },
  {
    key: 'map/neotokyo',
    localRel: '/assets/themes/maps/neotokyo-bg.jpg',
    width: 1280,
    wiki: 'Shinjuku',
    commons: ['Shinjuku night neon lights Tokyo', 'Tokyo night skyline Shibuya neon'],
  },
  {
    key: 'map/island',
    localRel: '/assets/themes/maps/island-bg.jpg',
    width: 1280,
    wiki: 'Bora_Bora',
    commons: ['Bora Bora aerial turquoise lagoon coral reef', 'Maldives coral atoll aerial lagoon'],
  },

  // ── Map 1: Global Metros (28 purchasable tiles) ──────────────────────────────
  { key: 'metros/1', localRel: '/assets/themes/metros/1-lagos.jpg', width: 800, wiki: 'Lekki-Ikoyi_Link_Bridge', commons: ['Lekki Ikoyi Link Bridge Lagos', 'Lagos Victoria Island skyline Nigeria'] },
  { key: 'metros/3', localRel: '/assets/themes/metros/3-cairo.jpg', width: 800, wiki: 'Great_Pyramid_of_Giza', commons: ['Pyramids of Giza Cairo Egypt', 'Giza pyramid complex sunset'] },
  { key: 'metros/5', localRel: '/assets/themes/metros/5-atlantic-air.jpg', width: 800, wiki: 'Heathrow_Airport', commons: ['Heathrow Airport terminal aircraft', 'John F. Kennedy International Airport terminal'] },
  { key: 'metros/6', localRel: '/assets/themes/metros/6-bangkok.jpg', width: 800, wiki: 'Wat_Arun', commons: ['Wat Arun Chao Phraya Bangkok twilight', 'Grand Palace Bangkok Thailand'] },
  { key: 'metros/8', localRel: '/assets/themes/metros/8-mexico-city.jpg', width: 800, wiki: 'Palacio_de_Bellas_Artes', commons: ['Palacio de Bellas Artes Mexico City', 'Angel of Independence Mexico City'] },
  { key: 'metros/9', localRel: '/assets/themes/metros/9-istanbul.jpg', width: 800, wiki: 'Hagia_Sophia', commons: ['Hagia Sophia Istanbul Bosphorus', 'Blue Mosque Istanbul sunset'] },
  { key: 'metros/11', localRel: '/assets/themes/metros/11-sao-paulo.jpg', width: 800, wiki: 'Octávio_Frias_de_Oliveira_Bridge', commons: ['Octavio Frias de Oliveira Bridge Sao Paulo', 'Avenida Paulista Sao Paulo skyline'] },
  { key: 'metros/12', localRel: '/assets/themes/metros/12-power-grid.jpg', width: 800, wiki: 'Electrical_substation', commons: ['High voltage electrical substation sunset', 'Power transmission lines twilight'] },
  { key: 'metros/13', localRel: '/assets/themes/metros/13-madrid.jpg', width: 800, wiki: 'Gran_Vía,_Madrid', commons: ['Gran Via Metropolis Building Madrid', 'Plaza Mayor Madrid Spain'] },
  { key: 'metros/14', localRel: '/assets/themes/metros/14-toronto.jpg', width: 800, wiki: 'CN_Tower', commons: ['CN Tower Toronto skyline dusk', 'Toronto Harbourfront skyline CN Tower'] },
  { key: 'metros/15', localRel: '/assets/themes/metros/15-pacific-air.jpg', width: 800, wiki: 'Haneda_Airport', commons: ['Tokyo Haneda Airport terminal aircraft', 'San Francisco International Airport terminal'] },
  { key: 'metros/16', localRel: '/assets/themes/metros/16-mumbai.jpg', width: 800, wiki: 'Bandra–Worli_Sea_Link', commons: ['Bandra Worli Sea Link Mumbai', 'Marine Drive Mumbai skyline'] },
  { key: 'metros/18', localRel: '/assets/themes/metros/18-seoul.jpg', width: 800, wiki: 'Gyeongbokgung', commons: ['Gyeongbokgung Palace Seoul South Korea', 'N Seoul Tower skyline night'] },
  { key: 'metros/19', localRel: '/assets/themes/metros/19-berlin.jpg', width: 800, wiki: 'Brandenburg_Gate', commons: ['Brandenburg Gate Berlin evening', 'Reichstag building Berlin Germany'] },
  { key: 'metros/21', localRel: '/assets/themes/metros/21-sydney.jpg', width: 800, wiki: 'Sydney_Opera_House', commons: ['Sydney Opera House Harbour Bridge', 'Sydney Harbour Opera House dusk'] },
  { key: 'metros/23', localRel: '/assets/themes/metros/23-los-angeles.jpg', width: 800, wiki: 'Downtown_Los_Angeles', commons: ['Downtown Los Angeles skyline twilight', 'Griffith Observatory Los Angeles skyline'] },
  { key: 'metros/24', localRel: '/assets/themes/metros/24-paris.jpg', width: 800, wiki: 'Eiffel_Tower', commons: ['Eiffel Tower Seine Paris sunset', 'Eiffel Tower Champ de Mars Paris'] },
  { key: 'metros/25', localRel: '/assets/themes/metros/25-equator-air.jpg', width: 800, wiki: 'Jewel_Changi_Airport', commons: ['Jewel Changi Airport waterfall Singapore', 'Changi Airport Singapore aircraft'] },
  { key: 'metros/26', localRel: '/assets/themes/metros/26-singapore.jpg', width: 800, wiki: 'Marina_Bay_Sands', commons: ['Marina Bay Sands Singapore night', 'Gardens by the Bay Marina Bay Singapore'] },
  { key: 'metros/27', localRel: '/assets/themes/metros/27-hong-kong.jpg', width: 800, wiki: 'Victoria_Harbour', commons: ['Victoria Harbour Hong Kong skyline night', 'Hong Kong Victoria Peak panorama'] },
  { key: 'metros/28', localRel: '/assets/themes/metros/28-water-works.jpg', width: 800, wiki: 'Hoover_Dam', commons: ['Hoover Dam hydroelectric reservoir', 'Water treatment plant reservoir aerial'] },
  { key: 'metros/29', localRel: '/assets/themes/metros/29-london.jpg', width: 800, wiki: 'Tower_Bridge', commons: ['Tower Bridge River Thames London twilight', 'Elizabeth Tower Big Ben Westminster London'] },
  { key: 'metros/31', localRel: '/assets/themes/metros/31-shanghai.jpg', width: 800, wiki: 'Lujiazui', commons: ['Lujiazui Pudong Shanghai skyline night', 'The Bund Shanghai Pudong skyline'] },
  { key: 'metros/32', localRel: '/assets/themes/metros/32-san-francisco.jpg', width: 800, wiki: 'Golden_Gate_Bridge', commons: ['Golden Gate Bridge San Francisco sunset', 'Golden Gate Bridge fog California'] },
  { key: 'metros/34', localRel: '/assets/themes/metros/34-tokyo.jpg', width: 800, wiki: 'Shibuya_Crossing', commons: ['Shibuya Crossing Tokyo evening', 'Tokyo Tower Zojo-ji skyline'] },
  { key: 'metros/35', localRel: '/assets/themes/metros/35-polar-air.jpg', width: 800, wiki: 'Helsinki_Airport', commons: ['Helsinki Airport snow runway aviation', 'Reykjavik Keflavik Airport terminal'] },
  { key: 'metros/37', localRel: '/assets/themes/metros/37-new-york.jpg', width: 800, wiki: 'Empire_State_Building', commons: ['Empire State Building Midtown Manhattan twilight', 'Times Square New York night'] },
  { key: 'metros/39', localRel: '/assets/themes/metros/39-dubai.jpg', width: 800, wiki: 'Burj_Khalifa', commons: ['Burj Khalifa Dubai Downtown skyline twilight', 'Dubai Marina skyline night'] },

  // ── Map 2: Indian Tech & Heritage (28 purchasable tiles) ─────────────────────
  { key: 'india/1', localRel: '/assets/themes/india/1-varanasi.jpg', width: 800, wiki: 'Dashashwamedh_Ghat', commons: ['Dashashwamedh Ghat Varanasi Ganges', 'Varanasi Ghats sunrise Ganges'] },
  { key: 'india/3', localRel: '/assets/themes/india/3-madurai.jpg', width: 800, wiki: 'Meenakshi_Temple', commons: ['Meenakshi Amman Temple Madurai gopuram', 'Madurai Meenakshi Temple towers'] },
  { key: 'india/5', localRel: '/assets/themes/india/5-delhi-metro.jpg', width: 800, wiki: 'Rajiv_Chowk_metro_station', commons: ['Delhi Metro train', 'Delhi Metro viaduct'] },
  { key: 'india/6', localRel: '/assets/themes/india/6-lucknow.jpg', width: 800, wiki: 'Bara_Imambara', commons: ['Bara Imambara Lucknow architecture', 'Rumi Darwaza Lucknow Uttar Pradesh'] },
  { key: 'india/8', localRel: '/assets/themes/india/8-indore.jpg', width: 800, wiki: 'Rajwada,_Indore', commons: ['Rajwada Palace Indore Madhya Pradesh', 'Lal Bagh Palace Indore'] },
  { key: 'india/9', localRel: '/assets/themes/india/9-bhubaneswar.jpg', width: 800, wiki: 'Lingaraja_Temple', commons: ['Lingaraja Temple Bhubaneswar Odisha', 'Mukteshvara Temple Bhubaneswar'] },
  { key: 'india/11', localRel: '/assets/themes/india/11-jaipur.jpg', width: 800, wiki: 'Hawa_Mahal', commons: ['Hawa Mahal Jaipur facade Rajasthan', 'Amber Fort Jaipur Rajasthan'] },
  { key: 'india/12', localRel: '/assets/themes/india/12-power-grid.jpg', width: 800, wiki: 'Bhadla_Solar_Park', commons: ['Solar power plant array India Rajasthan', 'Thermal power plant cooling towers India'] },
  { key: 'india/13', localRel: '/assets/themes/india/13-chandigarh.jpg', width: 800, wiki: 'Open_Hand_Monument', commons: ['Open Hand Monument Capitol Complex Chandigarh', 'Sukhna Lake Chandigarh'] },
  { key: 'india/14', localRel: '/assets/themes/india/14-nagpur.jpg', width: 800, wiki: 'Deekshabhoomi', commons: ['Deekshabhoomi stupa Nagpur Maharashtra', 'Futala Lake Nagpur'] },
  { key: 'india/15', localRel: '/assets/themes/india/15-hyderabad-metro.jpg', width: 800, wiki: 'Hyderabad_Metro', commons: ['Hyderabad Metro rail viaduct Telangana', 'Hyderabad Metro train station'] },
  { key: 'india/16', localRel: '/assets/themes/india/16-visakhapatnam.jpg', width: 800, wiki: 'Visakhapatnam', commons: ['RK Beach Visakhapatnam coastline', 'Kailasagiri Visakhapatnam view'] },
  { key: 'india/18', localRel: '/assets/themes/india/18-kochi.jpg', width: 800, wiki: 'Chinese_fishing_nets', commons: ['Chinese fishing nets Fort Kochi sunset', 'Kochi backwaters Kerala'] },
  { key: 'india/19', localRel: '/assets/themes/india/19-coimbatore.jpg', width: 800, wiki: 'Marudhamalai_Temple', commons: ['Marudhamalai Murugan Temple Coimbatore', 'Adiyogi Shiva statue Coimbatore'] },
  { key: 'india/21', localRel: '/assets/themes/india/21-ahmedabad.jpg', width: 800, wiki: 'Sabarmati_Riverfront', commons: ['Sabarmati Riverfront Atal Bridge Ahmedabad', 'Adalaj Stepwell Ahmedabad Gujarat'] },
  { key: 'india/23', localRel: '/assets/themes/india/23-pune.jpg', width: 800, wiki: 'Shaniwar_Wada', commons: ['Shaniwar Wada fort gate Pune', 'Aga Khan Palace Pune Maharashtra'] },
  { key: 'india/24', localRel: '/assets/themes/india/24-kolkata.jpg', width: 800, wiki: 'Victoria_Memorial,_Kolkata', commons: ['Victoria Memorial Kolkata reflection', 'Howrah Bridge Kolkata Hooghly river'] },
  { key: 'india/25', localRel: '/assets/themes/india/25-bengaluru-metro.jpg', width: 800, wiki: 'Namma_Metro', commons: ['Namma Metro train Bengaluru viaduct', 'Namma Metro Purple Line Bangalore'] },
  { key: 'india/26', localRel: '/assets/themes/india/26-noida.jpg', width: 800, wiki: 'Noida', commons: ['Noida Expressway skyline Uttar Pradesh', 'Okhla Bird Sanctuary Noida'] },
  { key: 'india/27', localRel: '/assets/themes/india/27-gurugram.jpg', width: 800, wiki: 'Gurgaon', commons: ['Cyber City Gurgaon', 'DLF Cyber Hub Gurgaon'] },
  { key: 'india/28', localRel: '/assets/themes/india/28-water-works.jpg', width: 800, wiki: 'Sardar_Sarovar_Dam', commons: ['Sardar Sarovar Dam Narmada Gujarat', 'Bhakra Dam reservoir India'] },
  { key: 'india/29', localRel: '/assets/themes/india/29-chennai.jpg', width: 800, wiki: 'Kapaleeshwarar_Temple', commons: ['Kapaleeshwarar Temple Mylapore Chennai', 'Chennai Central station heritage architecture'] },
  { key: 'india/31', localRel: '/assets/themes/india/31-hyderabad.jpg', width: 800, wiki: 'Charminar', commons: ['Charminar Hyderabad evening Telangana', 'Golconda Fort Hyderabad'] },
  { key: 'india/32', localRel: '/assets/themes/india/32-bengaluru.jpg', width: 800, wiki: 'Vidhana_Soudha', commons: ['Vidhana Soudha Bengaluru illuminated', 'Bangalore Palace Karnataka'] },
  { key: 'india/34', localRel: '/assets/themes/india/34-navi-mumbai.jpg', width: 800, wiki: 'Navi_Mumbai', commons: ['Vashi Palm Beach Road Navi Mumbai', 'DY Patil Stadium Nerul Navi Mumbai'] },
  { key: 'india/35', localRel: '/assets/themes/india/35-bullet-train.jpg', width: 800, wiki: 'E5_Series_Shinkansen', commons: ['Shinkansen E5 high speed train', 'Vande Bharat Express streamlined train India'] },
  { key: 'india/37', localRel: '/assets/themes/india/37-delhi.jpg', width: 800, wiki: 'India_Gate', commons: ['India Gate New Delhi illuminated sunset', 'Red Fort Lal Qila Delhi'] },
  { key: 'india/39', localRel: '/assets/themes/india/39-mumbai.jpg', width: 800, wiki: 'Gateway_of_India', commons: ['Gateway of India Taj Mahal Palace Mumbai', 'Chhatrapati Shivaji Maharaj Terminus Mumbai'] },

  // ── Map 3: Cyberpunk Neo-Tokyo (21 purchasable tiles) ────────────────────────
  { key: 'neotokyo/1', localRel: '/assets/themes/neotokyo/1-scrapyard-row.jpg', width: 800, wiki: 'Omoide_Yokocho', commons: ['Omoide Yokocho Shinjuku alley night', 'industrial steel factory night lights'] },
  { key: 'neotokyo/3', localRel: '/assets/themes/neotokyo/3-rust-alley.jpg', width: 800, wiki: 'Golden_Gai', commons: ['Shinjuku Golden Gai narrow alley night', 'Tokyo backstreet neon lanterns night'] },
  { key: 'neotokyo/4', localRel: '/assets/themes/neotokyo/4-maglev-a.jpg', width: 800, wiki: 'L0_Series', commons: ['SCMaglev L0 Series high speed train', 'Maglev streamlined futuristic train'] },
  { key: 'neotokyo/5', localRel: '/assets/themes/neotokyo/5-ramen-circuit.jpg', width: 800, wiki: 'Dōtonbori', commons: ['Dotonbori neon signs river Osaka night', 'Japanese yatai lanterns street night'] },
  { key: 'neotokyo/7', localRel: '/assets/themes/neotokyo/7-arcade-strip.jpg', width: 800, wiki: 'Akihabara', commons: ['Akihabara Electric Town neon night Tokyo', 'Akihabara SEGA arcade neon street'] },
  { key: 'neotokyo/9', localRel: '/assets/themes/neotokyo/9-cargo-net.jpg', width: 800, wiki: 'Port_of_Tokyo', commons: ['Port of Tokyo container cranes twilight', 'Tokyo Bay cargo port night lights'] },
  { key: 'neotokyo/10', localRel: '/assets/themes/neotokyo/10-fusion-reactor.jpg', width: 800, wiki: 'ITER', commons: ['Tokamak fusion reactor chamber interior', 'Large Hadron Collider particle detector'] },
  { key: 'neotokyo/11', localRel: '/assets/themes/neotokyo/11-port-mainframe.jpg', width: 800, wiki: 'Rainbow_Bridge_(Tokyo)', commons: ['Rainbow Bridge Tokyo Bay Odaiba night', 'Odaiba skyline Tokyo Bay night'] },
  { key: 'neotokyo/12', localRel: '/assets/themes/neotokyo/12-maglev-b.jpg', width: 800, wiki: 'Yurikamome', commons: ['Yurikamome elevated automated train Odaiba Tokyo', 'Tokyo monorail night city'] },
  { key: 'neotokyo/14', localRel: '/assets/themes/neotokyo/14-cable-harbor.jpg', width: 800, wiki: 'Odaiba', commons: ['Odaiba Fuji TV futuristic waterfront night', 'Yokohama Minato Mirai bay night skyline'] },
  { key: 'neotokyo/17', localRel: '/assets/themes/neotokyo/17-synth-market.jpg', width: 800, wiki: 'Kabukicho', commons: ['Kabukicho Shinjuku neon arch night Tokyo', 'Shinjuku neon billboards rain night'] },
  { key: 'neotokyo/19', localRel: '/assets/themes/neotokyo/19-chrome-plaza.jpg', width: 800, wiki: 'Ginza', commons: ['Tokyo International Forum', 'Ginza Tokyo night'] },
  { key: 'neotokyo/20', localRel: '/assets/themes/neotokyo/20-maglev-c.jpg', width: 800, wiki: 'N700S_Series_Shinkansen', commons: ['Shinkansen N700S night station Tokyo', 'Shinkansen high speed train dusk'] },
  { key: 'neotokyo/21', localRel: '/assets/themes/neotokyo/21-hologram-row.jpg', width: 800, wiki: 'Shibuya_109', commons: ['Shibuya night neon', 'Shibuya Center Street night'] },
  { key: 'neotokyo/23', localRel: '/assets/themes/neotokyo/23-skybridge.jpg', width: 800, wiki: 'Roppongi_Hills', commons: ['Roppongi Hills Mori Tower night Tokyo skyline', 'Tokyo Midtown night illuminated plaza'] },
  { key: 'neotokyo/25', localRel: '/assets/themes/neotokyo/25-aether-tower.jpg', width: 800, wiki: 'Tokyo_Skytree', commons: ['Tokyo Skytree illuminated purple blue night', 'Tokyo Skytree Sumida night view'] },
  { key: 'neotokyo/26', localRel: '/assets/themes/neotokyo/26-server-farm.jpg', width: 800, wiki: 'CERN_Data_Centre', commons: ['Server room rack', 'Data center server racks'] },
  { key: 'neotokyo/27', localRel: '/assets/themes/neotokyo/27-quantum-plaza.jpg', width: 800, wiki: 'Mode_Gakuen_Cocoon_Tower', commons: ['Mode Gakuen Cocoon Tower Shinjuku night', 'Nishi Shinjuku skyscrapers twilight'] },
  { key: 'neotokyo/28', localRel: '/assets/themes/neotokyo/28-maglev-d.jpg', width: 800, wiki: 'Tokyo_Station', commons: ['Tokyo Station Marunouchi night illuminated', 'Shinagawa Station concourse Tokyo'] },
  { key: 'neotokyo/30', localRel: '/assets/themes/neotokyo/30-zenith-core.jpg', width: 800, wiki: 'Tokyo_Tower', commons: ['Tokyo Tower orange night illumination skyline', 'Azabudai Hills Mori JP Tower Tokyo'] },
  { key: 'neotokyo/31', localRel: '/assets/themes/neotokyo/31-omega-citadel.jpg', width: 800, wiki: 'Tokyo_Metropolitan_Government_Building', commons: ['Tokyo Metropolitan Government Building night projection', 'Shinjuku skyscrapers illuminated night'] },

  // ── Map 4: Island Resort Tycoon (26 purchasable tiles) ───────────────────────
  { key: 'island/1', localRel: '/assets/themes/island/1-driftwood-cove.jpg', width: 800, wiki: 'Driftwood', commons: ['Driftwood beach', 'Tropical beach driftwood'] },
  { key: 'island/3', localRel: '/assets/themes/island/3-tide-pool-beach.jpg', width: 800, wiki: 'Intertidal_zone', commons: ['Tide pool rocks coast', 'Coastal tide pool sea'] },
  { key: 'island/4', localRel: '/assets/themes/island/4-ferry-north.jpg', width: 800, wiki: 'Hulhumalé', commons: ['Maldives jetty pier', 'Wooden pier tropical turquoise'] },
  { key: 'island/5', localRel: '/assets/themes/island/5-snorkel-point.jpg', width: 800, wiki: 'Coral_reef', commons: ['Vibrant tropical coral reef fish underwater', 'Great Barrier Reef turquoise water'] },
  { key: 'island/7', localRel: '/assets/themes/island/7-turtle-cove.jpg', width: 800, wiki: 'Green_sea_turtle', commons: ['Green sea turtle swimming coral reef', 'sea turtle clear tropical water'] },
  { key: 'island/8', localRel: '/assets/themes/island/8-reef-lodge.jpg', width: 800, wiki: 'Palawan', commons: ['El Nido Palawan limestone lagoon resort', 'tropical eco resort palm thatched beach'] },
  { key: 'island/10', localRel: '/assets/themes/island/10-palm-villas.jpg', width: 800, wiki: 'La_Digue', commons: ['Anse Source d Argent Seychelles', 'La Digue Seychelles beach palms'] },
  { key: 'island/11', localRel: '/assets/themes/island/11-desalination-plant.jpg', width: 800, wiki: 'Desalination', commons: ['Reverse osmosis desalination plant coastal', 'coastal water treatment facility ocean'] },
  { key: 'island/12', localRel: '/assets/themes/island/12-hammock-row.jpg', width: 800, wiki: 'Yasawa_Islands', commons: ['Beach hammock palm tree', 'Tropical palm beach turquoise'] },
  { key: 'island/13', localRel: '/assets/themes/island/13-coconut-court.jpg', width: 800, wiki: 'Cocos_nucifera', commons: ['coconut palm trees tropical white beach', 'tropical island coconut grove coast'] },
  { key: 'island/14', localRel: '/assets/themes/island/14-ferry-east.jpg', width: 800, wiki: 'Catamaran', commons: ['sailing catamaran moored turquoise bay island', 'catamaran sailboat crystal ocean'] },
  { key: 'island/15', localRel: '/assets/themes/island/15-lagoon-spa.jpg', width: 800, wiki: 'Infinity_pool', commons: ['tropical resort infinity pool ocean view', 'luxury spa lagoon pool palms sea'] },
  { key: 'island/17', localRel: '/assets/themes/island/17-kayak-marina.jpg', width: 800, wiki: 'Sea_kayak', commons: ['sea kayaks clear turquoise lagoon tropical', 'kayaking calm emerald bay'] },
  { key: 'island/19', localRel: '/assets/themes/island/19-sunset-pier.jpg', width: 800, wiki: 'Pier', commons: ['wooden pier sunset golden ocean', 'tropical sunset wooden boardwalk sea'] },
  { key: 'island/21', localRel: '/assets/themes/island/21-lava-lookout.jpg', width: 800, wiki: 'Kīlauea', commons: ['volcanic coastal lava cliffs Hawaii ocean', 'basalt sea cliffs volcanic island'] },
  { key: 'island/22', localRel: '/assets/themes/island/22-hot-springs.jpg', width: 800, wiki: 'Hot_spring', commons: ['natural geothermal hot spring steam pool', 'volcanic hot springs mineral pool'] },
  { key: 'island/23', localRel: '/assets/themes/island/23-ferry-south.jpg', width: 800, wiki: 'Harbor', commons: ['small island ferry harbor boats moored', 'Mediterranean tropical harbor boats'] },
  { key: 'island/24', localRel: '/assets/themes/island/24-crater-camp.jpg', width: 800, wiki: 'Volcanic_crater', commons: ['green volcanic crater lake mountain island', 'Rano Kau volcanic caldera Easter Island'] },
  { key: 'island/26', localRel: '/assets/themes/island/26-yacht-harbor.jpg', width: 800, wiki: 'Port_Hercule', commons: ['Yacht marina harbor boats', 'Monaco Port Hercule yachts'] },
  { key: 'island/28', localRel: '/assets/themes/island/28-dive-center.jpg', width: 800, wiki: 'Scuba_diving', commons: ['scuba diver coral reef tropical ocean', 'underwater coral wall divers sunlight'] },
  { key: 'island/29', localRel: '/assets/themes/island/29-solar-farm.jpg', width: 800, wiki: 'Photovoltaic_power_station', commons: ['solar photovoltaic power plant panels', 'island solar panels clean energy'] },
  { key: 'island/30', localRel: '/assets/themes/island/30-regatta-club.jpg', width: 800, wiki: 'Sailing', commons: ['sailing yacht regatta ocean blue water', 'racing sailboats coastal sea'] },
  { key: 'island/31', localRel: '/assets/themes/island/31-ferry-west.jpg', width: 800, wiki: 'Motorboat', commons: ['motorboat turquoise cove sunset', 'speedboat anchored tropical bay'] },
  { key: 'island/33', localRel: '/assets/themes/island/33-sky-bungalows.jpg', width: 800, wiki: 'Santorini', commons: ['Oia Santorini sea view', 'Amalfi coast cliff ocean'] },
  { key: 'island/34', localRel: '/assets/themes/island/34-overwater-suites.jpg', width: 800, wiki: 'Tahiti', commons: ['Bora Bora bungalow', 'Maldives water bungalows'] },
  { key: 'island/35', localRel: '/assets/themes/island/35-grand-atoll.jpg', width: 800, wiki: 'Bikini_Atoll', commons: ['Coral atoll aerial', 'Moorea lagoon aerial'] },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.status === 429 || res.status >= 500) {
      await sleep(1200 * (i + 1));
      continue;
    }
    if (!res.ok) return null;
    return res.json();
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
  // Derive Commons File:<name> from originalimage URL if possible so we get artist + license cleanly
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
  // Sort by index (relevance) and prefer landscape raster photos >= 600px wide
  pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  for (const page of pages) {
    const ii = page?.imageinfo?.[0];
    if (!ii) continue;
    if (!isRasterImageMime(ii.mime, page.title)) continue;
    const w = ii.width || 0;
    const h = ii.height || 1;
    if (w < 600 || w / h < 0.75) continue;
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
  for (let i = 0; i < 3; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.status === 429 || res.status >= 500) {
      await sleep(1500 * (i + 1));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 3000) throw new Error(`Downloaded image too small (${buf.length} bytes)`);
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, buf);
    return buf.length;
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

  console.log(`Fetching curated Wikimedia/Wikipedia image assets (${TARGETS.length} total)...`);

  for (let i = 0; i < TARGETS.length; i++) {
    const t = TARGETS[i];
    const destPath = path.join(ROOT, 'public', t.localRel.replace(/^\/+/, ''));

    // Keep already-downloaded valid files + attribution metadata
    const existingAttr = existingAttributions[t.localRel];
    if (existingAttr) {
      try {
        const stat = await fs.stat(destPath);
        if (stat.size >= 3000) {
          attributions[t.localRel] = existingAttr;
          continue;
        }
      } catch {
        // file missing on disk -> re-download below
      }
    }

    // Check if already downloaded on disk in case of partial resume? Always resolve attribution metadata too.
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

    // Gentle pacing to respect Wikimedia API
    await sleep(160);
  }

  const tsContent = `import type { ImageAttribution } from './types';

/**
 * Auto-generated attribution & source registry for all local map and property images.
 * Every file path references a verified asset under public/assets/themes/.
 */
export const IMAGE_ATTRIBUTIONS: Record<string, ImageAttribution> = ${JSON.stringify(attributions, null, 2)};
`;

  await fs.writeFile(OUT_ATTRIBUTIONS, tsContent, 'utf8');
  console.log(`\nDone. Success: ${Object.keys(attributions).length}/${TARGETS.length}, Failures: ${failures.length}`);
  if (failures.length > 0) {
    console.log('Failed keys:', failures);
    process.exitCode = 1;
  }
}

main();
