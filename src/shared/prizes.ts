export type PrizeRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface PrizeDef {
  id: string;
  name: string;
  subtitle: string;
  rarity: PrizeRarity;
  capsuleHex: number;
  capsuleCss: string;
  accentCss: string;
  cardBgStart: string;
  cardBgEnd: string;
  icon: 'earbuds' | 'steamer' | 'utensils' | 'camera' | 'watch' | 'speaker' | 'tumbler' | 'voucher';
  photoUrl?: string;
  weight: number;
}

export const PRIZES: readonly PrizeDef[] = [
  {
    id: 'earbuds',
    name: 'OpenTune Pro Earbuds',
    subtitle: 'Wireless Spatial Audio',
    rarity: 'epic',
    capsuleHex: 0x16c76d,
    capsuleCss: '#16c76d',
    accentCss: '#fbbf24',
    cardBgStart: '#0b1838',
    cardBgEnd: '#1a2f66',
    icon: 'earbuds',
    photoUrl: '/vouchers/earbuds.jpg',
    weight: 14,
  },
  {
    id: 'steamer',
    name: 'Portable Garment Steamer',
    subtitle: 'Travel Quick-Heat Edition',
    rarity: 'rare',
    capsuleHex: 0xff8c1a,
    capsuleCss: '#ff8c1a',
    accentCss: '#38bdf8',
    cardBgStart: '#18182e',
    cardBgEnd: '#2e2b58',
    icon: 'steamer',
    photoUrl: '/vouchers/steamer.jpg',
    weight: 14,
  },
  {
    id: 'utensils',
    name: 'Chef Utensils Set',
    subtitle: '7-Piece Titanium Finish',
    rarity: 'rare',
    capsuleHex: 0x20d6e6,
    capsuleCss: '#20d6e6',
    accentCss: '#67e8f9',
    cardBgStart: '#0d2230',
    cardBgEnd: '#1b3f56',
    icon: 'utensils',
    photoUrl: '/vouchers/utensils.jpg',
    weight: 15,
  },
  {
    id: 'camera',
    name: 'Instant Mini Camera',
    subtitle: 'Retro Print + Film Pack',
    rarity: 'legendary',
    capsuleHex: 0xfacc15,
    capsuleCss: '#facc15',
    accentCss: '#fde047',
    cardBgStart: '#23170b',
    cardBgEnd: '#4b2f0e',
    icon: 'camera',
    photoUrl: '/vouchers/camera.jpg',
    weight: 10,
  },
  {
    id: 'watch',
    name: 'Pulse AMOLED Watch',
    subtitle: 'Sapphire Glass Edition',
    rarity: 'epic',
    capsuleHex: 0x2563eb,
    capsuleCss: '#2563eb',
    accentCss: '#60a5fa',
    cardBgStart: '#0c1733',
    cardBgEnd: '#1e3a78',
    icon: 'watch',
    photoUrl: '/vouchers/watch.jpg',
    weight: 12,
  },
  {
    id: 'speaker',
    name: 'Aura Mini Speaker',
    subtitle: '360° Deep Bass Bluetooth',
    rarity: 'common',
    capsuleHex: 0xe11d74,
    capsuleCss: '#e11d74',
    accentCss: '#f472b6',
    cardBgStart: '#2a0f25',
    cardBgEnd: '#521a45',
    icon: 'speaker',
    photoUrl: '/vouchers/speaker.jpg',
    weight: 18,
  },
  {
    id: 'tumbler',
    name: 'Thermo Steel Tumbler',
    subtitle: '24h Cold Insulated',
    rarity: 'common',
    capsuleHex: 0x8b5cf6,
    capsuleCss: '#8b5cf6',
    accentCss: '#c4b5fd',
    cardBgStart: '#1d1338',
    cardBgEnd: '#3b2475',
    icon: 'tumbler',
    photoUrl: '/vouchers/tumbler.jpg',
    weight: 18,
  },
  {
    id: 'voucher',
    name: 'VIP Gift Voucher',
    subtitle: 'Instant Booth Redemption',
    rarity: 'rare',
    capsuleHex: 0xef4444,
    capsuleCss: '#ef4444',
    accentCss: '#fca5a5',
    cardBgStart: '#2e0f14',
    cardBgEnd: '#5f1924',
    icon: 'voucher',
    photoUrl: '/vouchers/voucher.jpg',
    weight: 14,
  },
] as const;

export function pickWeightedPrize(rng: () => number = Math.random): PrizeDef {
  const total = PRIZES.reduce((acc, p) => acc + p.weight, 0);
  let r = rng() * total;
  for (const prize of PRIZES) {
    r -= prize.weight;
    if (r <= 0) return prize;
  }
  return PRIZES[0];
}

export function generateClaimCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'CLW-';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}
