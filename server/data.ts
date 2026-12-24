export type CurrencyCode = 'ZMW' | 'USD';

export type LodgeCategory = 'SAFARI_LODGE' | 'BOUTIQUE_HOTEL' | 'RIVER_RESORT' | 'ECO_CAMP';

export type TransferOption = 'NONE' | 'AIRPORT_4X4' | 'BOAT_TRANSFER' | 'CHARTER_FLIGHT';

export interface ReviewItem {
  id: string;
  lodgeId: string;
  authorName: string;
  originCity: string;
  rating: number;
  title: string;
  body: string;
  stayType: string;
  createdAt: string;
}

export interface LodgeRecord {
  id: string;
  name: string;
  province: string;
  destination: string;
  category: LodgeCategory;
  rating: number;
  reviewCount: number;
  travelersChoice: boolean;
  ecoCertified: boolean;
  pricePerNightZmw: number;
  parkFeePerGuestPerDayZmw: number;
  roomsAvailable: number;
  activeViewers: number;
  hasStarlink: boolean;
  starlinkMbps: number;
  hasSolarBackup: boolean;
  instantConfirm: boolean;
  bestSeason: string;
  coordinates: { lat: number; lng: number };
  imageUrl: string | null;
  visualTheme: 'zambezi' | 'luangwa' | 'lusaka' | 'lower-zambezi' | 'kafue' | 'kariba';
  highlights: string[];
  transferOptions: TransferOption[];
  description: string;
  checkInTime: string;
  checkOutTime: string;
}

export const ZMW_TO_USD_RATE = 0.037;

export const TRANSFER_COSTS_ZMW: Record<TransferOption, number> = {
  NONE: 0,
  AIRPORT_4X4: 1250,
  BOAT_TRANSFER: 1850,
  CHARTER_FLIGHT: 9600
};

export const INITIAL_LODGES: LodgeRecord[] = [
  {
    id: 'zm-lvi-royal-chundu',
    name: 'Royal Chundu Zambezi River Lodge',
    province: 'Southern Province',
    destination: 'Livingstone & Zambezi',
    category: 'RIVER_RESORT',
    rating: 4.9,
    reviewCount: 842,
    travelersChoice: true,
    ecoCertified: true,
    pricePerNightZmw: 14800,
    parkFeePerGuestPerDayZmw: 540,
    roomsAvailable: 3,
    activeViewers: 14,
    hasStarlink: true,
    starlinkMbps: 185,
    hasSolarBackup: true,
    instantConfirm: true,
    bestSeason: 'May – November',
    coordinates: { lat: -17.8102, lng: 25.5681 },
    imageUrl: '/src/assets/images/royal_chundu_zambezi_1798096593010.jpg',
    visualTheme: 'zambezi',
    highlights: ['Private Island Suites', 'Victoria Falls Heli Access', 'Guided Sunset Cruises'],
    transferOptions: ['AIRPORT_4X4', 'BOAT_TRANSFER', 'CHARTER_FLIGHT'],
    description: 'Relais & Chateaux sanctuary upstream from Mosi-oa-Tunya with private teak river decks, butler-served riverside dining, and uninterrupted solar power.',
    checkInTime: '14:00',
    checkOutTime: '11:00'
  },
  {
    id: 'zm-slw-chinzombo',
    name: 'Time + Tide Chinzombo Camp',
    province: 'Eastern Province',
    destination: 'South Luangwa National Park',
    category: 'SAFARI_LODGE',
    rating: 4.95,
    reviewCount: 519,
    travelersChoice: true,
    ecoCertified: true,
    pricePerNightZmw: 19500,
    parkFeePerGuestPerDayZmw: 810,
    roomsAvailable: 2,
    activeViewers: 19,
    hasStarlink: true,
    starlinkMbps: 140,
    hasSolarBackup: true,
    instantConfirm: true,
    bestSeason: 'June – October',
    coordinates: { lat: -13.1055, lng: 31.7891 },
    imageUrl: '/src/assets/images/south_luangwa_chinzombo_1798096592794.jpg',
    visualTheme: 'luangwa',
    highlights: ['Walking Safaris', 'Leopard Corridor', 'Private Plunge Pools'],
    transferOptions: ['AIRPORT_4X4', 'CHARTER_FLIGHT'],
    description: 'Architectural timber and canvas villas perched along a sweeping curve of the Luangwa River, crafted for walking safaris and private night drives.',
    checkInTime: '13:30',
    checkOutTime: '10:30'
  },
  {
    id: 'zm-lun-latitude15',
    name: 'Latitude 15 Degrees Boutique Hotel',
    province: 'Lusaka Province',
    destination: 'Kabulonga, Lusaka',
    category: 'BOUTIQUE_HOTEL',
    rating: 4.7,
    reviewCount: 1124,
    travelersChoice: true,
    ecoCertified: false,
    pricePerNightZmw: 4600,
    parkFeePerGuestPerDayZmw: 0,
    roomsAvailable: 7,
    activeViewers: 11,
    hasStarlink: true,
    starlinkMbps: 240,
    hasSolarBackup: true,
    instantConfirm: true,
    bestSeason: 'Year-round',
    coordinates: { lat: -15.4294, lng: 28.3489 },
    imageUrl: '/src/assets/images/lusaka_latitude15_1798096592607.jpg',
    visualTheme: 'lusaka',
    highlights: ['Executive Co-working', 'Heated Lap Pool', 'Contemporary Art Gallery'],
    transferOptions: ['NONE', 'AIRPORT_4X4'],
    description: 'Contemporary urban retreat in leafy Kabulonga pairing Zambian visual arts, seasonal dining, executive lounges, and uninterrupted hybrid solar power.',
    checkInTime: '14:00',
    checkOutTime: '11:00'
  },
  {
    id: 'zm-lzp-sausage-tree',
    name: 'Sausage Tree Camp Lower Zambezi',
    province: 'Lusaka Province',
    destination: 'Lower Zambezi National Park',
    category: 'ECO_CAMP',
    rating: 4.9,
    reviewCount: 407,
    travelersChoice: true,
    ecoCertified: true,
    pricePerNightZmw: 17900,
    parkFeePerGuestPerDayZmw: 810,
    roomsAvailable: 3,
    activeViewers: 12,
    hasStarlink: true,
    starlinkMbps: 132,
    hasSolarBackup: true,
    instantConfirm: true,
    bestSeason: 'April – November',
    coordinates: { lat: -15.6542, lng: 29.3917 },
    imageUrl: '/src/assets/images/lower_zambezi_sausage_tree_1798096593251.jpg',
    visualTheme: 'lower-zambezi',
    highlights: ['Canoe Safaris', 'Tiger Fishing', 'Personal Butler'],
    transferOptions: ['BOAT_TRANSFER', 'CHARTER_FLIGHT'],
    description: 'Minimalist white canvas suites set directly on the Lower Zambezi floodplain with mokoro canoe safaris and escarpment views at dawn.',
    checkInTime: '14:00',
    checkOutTime: '10:30'
  },
  {
    id: 'zm-kaf-ila-safari',
    name: 'Ila Safari Lodge Kafue',
    province: 'Central Province',
    destination: 'Kafue National Park',
    category: 'ECO_CAMP',
    rating: 4.8,
    reviewCount: 318,
    travelersChoice: false,
    ecoCertified: true,
    pricePerNightZmw: 8200,
    parkFeePerGuestPerDayZmw: 675,
    roomsAvailable: 4,
    activeViewers: 8,
    hasStarlink: true,
    starlinkMbps: 155,
    hasSolarBackup: true,
    instantConfirm: true,
    bestSeason: 'May – November',
    coordinates: { lat: -15.7662, lng: 26.0175 },
    imageUrl: '/src/assets/images/kafue_ila_safari_1798096593501.jpg',
    visualTheme: 'kafue',
    highlights: ['Electric Safari Cruisers', 'Silent Solar Boat', 'Kafue Riverfront'],
    transferOptions: ['AIRPORT_4X4', 'BOAT_TRANSFER'],
    description: 'Zambia’s pioneering e-safari lodge running quiet solar-charged game drives and electric river boats straight off the Kafue shoreline.',
    checkInTime: '14:00',
    checkOutTime: '10:00'
  },
  {
    id: 'zm-kar-eagles-rest',
    name: 'Lake Kariba Eagles Rest Suites',
    province: 'Southern Province',
    destination: 'Siavonga, Lake Kariba',
    category: 'RIVER_RESORT',
    rating: 4.6,
    reviewCount: 615,
    travelersChoice: false,
    ecoCertified: true,
    pricePerNightZmw: 3450,
    parkFeePerGuestPerDayZmw: 0,
    roomsAvailable: 6,
    activeViewers: 10,
    hasStarlink: true,
    starlinkMbps: 170,
    hasSolarBackup: true,
    instantConfirm: true,
    bestSeason: 'Year-round',
    coordinates: { lat: -16.5335, lng: 28.7165 },
    imageUrl: null,
    visualTheme: 'kariba',
    highlights: ['Infinity Lake Views', 'Houseboat Charters', 'Family Villas'],
    transferOptions: ['NONE', 'AIRPORT_4X4', 'BOAT_TRANSFER'],
    description: 'Hillside suites overlooking the vast blue waters of Lake Kariba with private marina moorings, sunset cruises, and spacious family residences.',
    checkInTime: '14:00',
    checkOutTime: '10:00'
  }
];

export const INITIAL_REVIEWS: ReviewItem[] = [
  {
    id: 'rev-1',
    lodgeId: 'zm-lvi-royal-chundu',
    authorName: 'Mwila Phiri',
    originCity: 'Lusaka',
    rating: 5,
    title: 'Pre-cleared boat transfer made arrival effortless',
    body: 'Checking in with our encrypted QR pass and having the river boat waiting upstream saved over an hour. Starlink held crystal-clear video calls from the deck.',
    stayType: 'Couple',
    createdAt: '2026-11-18'
  },
  {
    id: 'rev-2',
    lodgeId: 'zm-slw-chinzombo',
    authorName: 'Claire Henderson',
    originCity: 'London',
    rating: 5,
    title: 'Three leopard sightings and flawless solar comfort',
    body: 'Bundling the DNPW conservation permits directly into the booking eliminated every park-gate delay. Exceptional architecture right on the river.',
    stayType: 'Safari',
    createdAt: '2026-10-29'
  },
  {
    id: 'rev-3',
    lodgeId: 'zm-lun-latitude15',
    authorName: 'Chanda Mulenga',
    originCity: 'Ndola',
    rating: 5,
    title: 'Best executive base in Lusaka',
    body: 'Zero load-shedding disruption all week, fast Starlink, and fantastic breakfast by the pool. Booking took under two minutes.',
    stayType: 'Business',
    createdAt: '2026-12-03'
  },
  {
    id: 'rev-4',
    lodgeId: 'zm-lzp-sausage-tree',
    authorName: 'David Okafor',
    originCity: 'Nairobi',
    rating: 5,
    title: 'Canoeing past elephants at sunrise',
    body: 'Every transfer from the airstrip lined up with surgical accuracy. The tented suites are understated perfection.',
    stayType: 'Safari',
    createdAt: '2026-11-04'
  },
  {
    id: 'rev-5',
    lodgeId: 'zm-kaf-ila-safari',
    authorName: 'Thandiwe Banda',
    originCity: 'Kitwe',
    rating: 5,
    title: 'Silent electric boat changed our safari forever',
    body: 'Gliding silently along the Kafue at sunset without engine noise brought us closer to hippos and birdlife than any trip before.',
    stayType: 'Family',
    createdAt: '2026-11-26'
  },
  {
    id: 'rev-6',
    lodgeId: 'zm-kar-eagles-rest',
    authorName: 'Kelvin Sichone',
    originCity: 'Livingstone',
    rating: 4.5,
    title: 'Effortless weekend drive from Lusaka',
    body: 'Great lakeside value with dependable solar power and direct houseboat boarding for families.',
    stayType: 'Family',
    createdAt: '2026-12-10'
  }
];

export const LIVE_TICKER_CITIES = [
  'Lusaka',
  'Ndola',
  'Livingstone',
  'Kitwe',
  'London',
  'Johannesburg',
  'Nairobi',
  'Cape Town'
];
