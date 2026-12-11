export type SceneZone = "home" | "artist" | "merch" | "news" | "mgmt" | "radio";

// Update with the live Jenny Rejects merch storefront URL
export const JENNY_REJECTS_MERCH_URL = "https://jennyrejects.club";

export interface TrackItem {
  num: string;
  title: string;
  duration: string;
  audioUrl: string;
}

export interface ReleaseItem {
  id: string;
  slug: string;
  title: string;
  artist: string;
  format: string;
  year: string;
  price: number;
  status: "Upcoming Drop" | "Single" | "In Print" | "Pre-Order" | "Out of Print";
  blurb: string;
  coverUrl: string;
  accentHex: string;
  beamColor: string;
  vinylColor: string;
  labelColor: string;
  hasCobwebs?: boolean;
  previewTrack: string;
  tracklist: TrackItem[];
}

export interface ArtistProfile {
  slug: string;
  name: string;
  role: string;
  accentHex: string;
  bio: string;
  releaseIdx: number;
  featuredCredits: string;
  websiteUrl?: string;
  websiteLabel?: string;
}

export interface MerchItem {
  id: string;
  title: string;
  subtitle: string;
  category: "Vinyl" | "Apparel" | "Cassette";
  price: number;
  colorHex: string;
  modelType: "vinyl" | "cassette" | "hoodie";
  edition: string;
  coverUrl?: string;
}

export interface NewsEntry {
  id: string;
  date: string;
  tag: string;
  title: string;
  body: string;
  accentHex: string;
}

export const RELEASES: ReleaseItem[] = [
  {
    id: "SNTY-001",
    slug: "i-fear-the-end",
    title: "I FEAR THE END",
    artist: "Jenny Rejects",
    format: "EP",
    year: "2026",
    price: 28,
    status: "Upcoming Drop",
    blurb:
      "Alternative, indie emo inspired tracks from Jenny Rejects expressing pain, love, heartbreak, and fear.",
    coverUrl: "/artwork/i-fear-the-end.jpg",
    accentHex: "#A6847B",
    beamColor: "#DFD0C6",
    vinylColor: "#241E1C",
    labelColor: "#A6847B",
    hasCobwebs: false,
    previewTrack: "you never really cared",
    tracklist: [
      {
        num: "1.",
        title: "you never really cared",
        duration: "01:58",
        audioUrl: "/audio/01-you-never-really-cared.m4a",
      },
      {
        num: "2.",
        title: "you would always betray me",
        duration: "02:02",
        audioUrl: "/audio/02-you-would-always-betray-me.m4a",
      },
      {
        num: "3.",
        title: "CONTEMPLATE",
        duration: "03:18",
        audioUrl: "/audio/03-contemplate.m4a",
      },
      {
        num: "4.",
        title: "you tore me apart",
        duration: "01:59",
        audioUrl: "/audio/04-you-tore-me-apart.m4a",
      },
    ],
  },
  {
    id: "SNTY-002",
    slug: "contemplate",
    title: "CONTEMPLATE",
    artist: "Jenny Rejects & darcy's basement",
    format: "SINGLE",
    year: "2026",
    price: 16,
    status: "Single",
    blurb:
      "Lead single from I FEAR THE END by Jenny Rejects & darcy's basement.",
    coverUrl: "/artwork/contemplate.jpg",
    accentHex: "#DD0D10",
    beamColor: "#E2383C",
    vinylColor: "#4a0b12",
    labelColor: "#DD0D10",
    hasCobwebs: true,
    previewTrack: "CONTEMPLATE",
    tracklist: [
      {
        num: "A.",
        title: "CONTEMPLATE",
        duration: "03:18",
        audioUrl: "/audio/03-contemplate.m4a",
      },
    ],
  },
];

export const ARTISTS: ArtistProfile[] = [
  {
    slug: "jenny-rejects",
    name: "Jenny Rejects",
    role: "FOUNDER // ARTIST",
    accentHex: "#A6847B",
    bio: "Alternative, indie emo inspired tracks expressing pain, love, heartbreak, and fear. Founder of Snooty Records, releasing the upcoming 4-track EP 'I FEAR THE END' and lead single 'CONTEMPLATE'.",
    releaseIdx: 0,
    featuredCredits: "I FEAR THE END (EP) · CONTEMPLATE (Single)",
    websiteUrl: "https://jennyrejects.club",
    websiteLabel: "jennyrejects.club",
  },
  {
    slug: "darcys-basement",
    name: "darcy's basement",
    role: "SIGNED ARTIST // LABEL PARTNER",
    accentHex: "#DD0D10",
    bio: "Signed artist and partner at Snooty Records, helping run the label alongside building the infrastructure and software for Fracital Services (hosting Snooty Services). Primary artist alongside Jenny Rejects on 'CONTEMPLATE' (SNTY-002).",
    releaseIdx: 1,
    featuredCredits: "CONTEMPLATE (SNTY-002) · Fracital Services",
  },
];

export const MERCH_ITEMS: MerchItem[] = [
  {
    id: "merch-ep01",
    title: "I FEAR THE END — 12\" EP",
    subtitle: "Jenny Rejects · 180g Smoky Bone Vinyl + Matte Tip-On Sleeve",
    category: "Vinyl",
    price: 28,
    colorHex: "#A6847B",
    modelType: "vinyl",
    edition: "UPCOMING DROP",
    coverUrl: "/artwork/i-fear-the-end.jpg",
  },
  {
    id: "merch-contemplate",
    title: "CONTEMPLATE — 7\" Single",
    subtitle: "Jenny Rejects & darcy's basement · Crimson Cobweb Pressing",
    category: "Vinyl",
    price: 16,
    colorHex: "#DD0D10",
    modelType: "vinyl",
    edition: "SINGLE",
    coverUrl: "/artwork/contemplate.jpg",
  },
  {
    id: "merch-tape",
    title: "I FEAR THE END — Cassette",
    subtitle: "High-Bias Chrome Tape // Hand-Numbered J-Card",
    category: "Cassette",
    price: 14,
    colorHex: "#B5ABA3",
    modelType: "cassette",
    edition: "LTD. 100",
  },
  {
    id: "merch-hoodie",
    title: "SNOOTY HIGHWAY HOODIE",
    subtitle: "480gsm Washed Charcoal // Distressed Chest Emblem",
    category: "Apparel",
    price: 68,
    colorHex: "#9C8B84",
    modelType: "hoodie",
    edition: "SMALL RUN",
  },
];

export interface RadioTrack {
  id: string;
  title: string;
  artist: string;
  releaseId: string;
  releaseTitle: string;
  duration: string;
  audioUrl: string;
  artistSlugs: string[];
}

export interface RadioStation {
  id: string;
  freq: string;
  name: string;
  tagline: string;
  trackFilter?: (track: RadioTrack) => boolean;
}

export const RADIO_TRACKS: RadioTrack[] = [
  {
    id: "snty-001-01",
    title: "you never really cared",
    artist: "Jenny Rejects",
    releaseId: "SNTY-001",
    releaseTitle: "I FEAR THE END",
    duration: "01:58",
    audioUrl: "/audio/01-you-never-really-cared.m4a",
    artistSlugs: ["jenny-rejects"],
  },
  {
    id: "snty-001-02",
    title: "you would always betray me",
    artist: "Jenny Rejects",
    releaseId: "SNTY-001",
    releaseTitle: "I FEAR THE END",
    duration: "02:02",
    audioUrl: "/audio/02-you-would-always-betray-me.m4a",
    artistSlugs: ["jenny-rejects"],
  },
  {
    id: "snty-002-01",
    title: "CONTEMPLATE",
    artist: "Jenny Rejects & darcy's basement",
    releaseId: "SNTY-002",
    releaseTitle: "CONTEMPLATE",
    duration: "03:18",
    audioUrl: "/audio/03-contemplate.m4a",
    artistSlugs: ["jenny-rejects", "darcys-basement"],
  },
  {
    id: "snty-001-04",
    title: "you tore me apart",
    artist: "Jenny Rejects",
    releaseId: "SNTY-001",
    releaseTitle: "I FEAR THE END",
    duration: "01:59",
    audioUrl: "/audio/04-you-tore-me-apart.m4a",
    artistSlugs: ["jenny-rejects"],
  },
];

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: "all-snooty",
    freq: "99.7 FM",
    name: "ALL SNOOTY",
    tagline: "Every release from Jenny Rejects & Snooty Records",
  },
  {
    id: "jenny-rejects",
    freq: "94.3 FM",
    name: "JENNY REJECTS",
    tagline: "I FEAR THE END & singles",
    trackFilter: (t) => t.artistSlugs.includes("jenny-rejects"),
  },
  {
    id: "darcys-basement",
    freq: "101.9 FM",
    name: "DARCY'S BASEMENT",
    tagline: "darcy's basement catalog & features",
    trackFilter: (t) => t.artistSlugs.includes("darcys-basement"),
  },
];

export const NEWS_ENTRIES: NewsEntry[] = [
  {
    id: "news-1",
    date: "DEC 10, 2026",
    tag: "UPCOMING EP",
    title: "Jenny Rejects — 'I FEAR THE END' EP Tracklist & Audio Live",
    body: "Listen to all four tracks directly under the moonbeam: 'you never really cared', 'you would always betray me', 'CONTEMPLATE', and 'you tore me apart'.",
    accentHex: "#A6847B",
  },
  {
    id: "news-2",
    date: "NOV 28, 2026",
    tag: "NEW SINGLE",
    title: "Jenny Rejects & darcy's basement — 'CONTEMPLATE' Out Soon",
    body: "Jenny Rejects and signed artist & label partner darcy's basement drop their crimson-drenched single 'CONTEMPLATE'. Click CONTEMPLATE on the highway stage to watch the webs descend.",
    accentHex: "#DD0D10",
  },
];
