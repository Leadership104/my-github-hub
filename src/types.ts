export interface Destination {
  id: string;
  city: string;
  country: string;
  emoji: string;
  lat: number;
  lng: number;
  rating: number;
  pop: string;
  wikiTitle?: string;
  speed: number;
  safetyScore: number;
  monthlyCost: number;
  weatherDesc: string;
  temp: number;
  tags: string[];
  popular: boolean;
  desc: string;
}

export interface Booking {
  id: string;
  type: 'flight' | 'hotel' | 'cruise' | 'car' | 'insurance' | 'esim';
  provider: string;
  name: string;
  confirmationCode?: string;
  checkIn?: string;
  checkOut?: string;
  departureTime?: string;
  arrivalTime?: string;
  flightNumber?: string;
  address?: string;
  notes?: string;
  affiliateUrl?: string;
  bookedAt: number;
}

export interface Trip {
  id: string;
  title?: string;
  groupId?: string;
  ownerId?: string;
  dest: string;
  country: string;
  emoji: string;
  start: string;
  end: string;
  /** Optional explicit arrival datetime (ISO local, e.g. 2026-04-10T15:30) */
  arrivalAt?: string;
  /** Optional explicit departure datetime (ISO local) */
  departureAt?: string;
  notes: string;
  status: 'upcoming' | 'active' | 'past' | 'cancelled';
  items: ItineraryItem[];
  bookings?: Booking[];
  invites?: string[];
  isSample?: boolean;
  createdAt?: number;
  photo?: string;          // real city photo (hero)
  summary?: string;        // city overview
  gallery?: string[];      // 3-4 supplemental real photos
  history?: string;        // historical blurb
  areaOverview?: string;   // area / geography blurb
}

export interface ItineraryItem {
  id: string;
  place?: string;
  day: number;
  time: string;
  title: string;
  done: boolean;
}

export interface PlaceCategory {
  id: string;
  label: string;
  emoji: string;
  query: string;
}

export interface SubCategory {
  label: string;
  query: string;
  emoji: string;
}

export interface CryptoPrice {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  icon: string;
}

export interface MetalPrice {
  symbol: string;
  label: string;
  price: string;
}

export interface BTCMerchant {
  lat: number;
  lng: number;
  name: string;
  type: string;
  source: 'btcmap' | 'cashapp';
  tags?: Record<string, string>;
}

export interface CashAppMerchant {
  lat: number;
  lng: number;
  name: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  timestamp: number;
  sources?: string[];
}

export interface Group {
  id: string;
  name: string;
  emoji: string;
  members: number;
  lastMessage: string;
  unread: number;
  messages: GroupMessage[];
}

export interface GroupMessage {
  id: string;
  sender: string;
  text: string;
  mine: boolean;
  time: string;
}

export interface DemoPlace {
  emoji: string;
  name: string;
  addr: string;
  rating: string;
  dist: string;
  isOpen: boolean;
  reviews: number;
  price: string;
}

export type TabId = 'home' | 'ai' | 'trips' | 'places' | 'maps' | 'wallet' | 'groups' | 'safety' | 'atm' | 'perks' | 'fuel' | 'business' | 'recreation';

export type RecreationCategory = 'all' | 'camping' | 'hiking' | 'water' | 'winter' | 'adventure' | 'cycling' | 'wildlife' | 'fitness';

export interface RecreationSpot {
  id: string;
  name: string;
  category: RecreationCategory;
  source: 'recreation.gov' | 'nps' | 'osm' | 'parks_canada' | 'featured';
  lat: number;
  lng: number;
  distKm?: number;
  description?: string;
  amenities?: string[];
  activities?: string[];
  cost?: string;
  reservable?: boolean;
  reservationUrl?: string;
  imageUrl?: string;
  difficulty?: 'easy' | 'moderate' | 'hard';
  lengthKm?: number;
  elevationM?: number;
  season?: string;
  rating?: number;
  parkName?: string;
  phone?: string;
  website?: string;
}
