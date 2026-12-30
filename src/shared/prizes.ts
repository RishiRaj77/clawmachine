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
    capsuleHex: 0x10b981,
    capsuleCss: '#10b981',
    accentCss: '#ff3f6c',
    cardBgStart: '#160b1c',
    cardBgEnd: '#2c1535',
    icon: 'earbuds',
    photoUrl: '/vouchers/earbuds.webp',
    weight: 14,
  },
  {
    id: 'steamer',
    name: 'Portable Garment Steamer',
    subtitle: 'Travel Quick-Heat Edition',
    rarity: 'rare',
    capsuleHex: 0xff6b35,
    capsuleCss: '#ff6b35',
    accentCss: '#fdb813',
    cardBgStart: '#1d101b',
    cardBgEnd: '#3b1d2e',
    icon: 'steamer',
    photoUrl: '/vouchers/steamer.webp',
    weight: 14,
  },
  {
    id: 'utensils',
    name: 'Chef Utensils Set',
    subtitle: '7-Piece Titanium Finish',
    rarity: 'rare',
    capsuleHex: 0xf472b6,
    capsuleCss: '#f472b6',
    accentCss: '#ff905a',
    cardBgStart: '#1b0f1f',
    cardBgEnd: '#36193b',
    icon: 'utensils',
    photoUrl: '/vouchers/utensils.webp',
    weight: 15,
  },
  {
    id: 'camera',
    name: 'Instant Mini Camera',
    subtitle: 'Retro Print + Film Pack',
    rarity: 'legendary',
    capsuleHex: 0xfdb813,
    capsuleCss: '#fdb813',
    accentCss: '#ff3f6c',
    cardBgStart: '#23140b',
    cardBgEnd: '#472814',
    icon: 'camera',
    photoUrl: '/vouchers/camera.webp',
    weight: 10,
  },
  {
    id: 'watch',
    name: 'Pulse AMOLED Watch',
    subtitle: 'Sapphire Glass Edition',
    rarity: 'epic',
    capsuleHex: 0x4f46e5,
    capsuleCss: '#4f46e5',
    accentCss: '#ff3f6c',
    cardBgStart: '#12102c',
    cardBgEnd: '#251f52',
    icon: 'watch',
    photoUrl: '/vouchers/watch.webp',
    weight: 12,
  },
  {
    id: 'speaker',
    name: 'Aura Mini Speaker',
    subtitle: '360° Deep Bass Bluetooth',
    rarity: 'common',
    capsuleHex: 0xff3f6c,
    capsuleCss: '#ff3f6c',
    accentCss: '#ff905a',
    cardBgStart: '#260c1b',
    cardBgEnd: '#4f1535',
    icon: 'speaker',
    photoUrl: '/vouchers/speaker.webp',
    weight: 18,
  },
  {
    id: 'tumbler',
    name: 'Thermo Steel Tumbler',
    subtitle: '24h Cold Insulated',
    rarity: 'common',
    capsuleHex: 0x9d34da,
    capsuleCss: '#9d34da',
    accentCss: '#f472b6',
    cardBgStart: '#1d1030',
    cardBgEnd: '#3b1c5f',
    icon: 'tumbler',
    photoUrl: '/vouchers/tumbler.webp',
    weight: 18,
  },
  {
    id: 'voucher',
    name: 'Myntra VIP Voucher',
    subtitle: 'Instant Fashion Redemption',
    rarity: 'rare',
    capsuleHex: 0xe11d48,
    capsuleCss: '#e11d48',
    accentCss: '#fdb813',
    cardBgStart: '#2b0d16',
    cardBgEnd: '#571528',
    icon: 'voucher',
    photoUrl: '/vouchers/voucher.webp',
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
  let code = 'MYN-';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}
