import type { WinRecord } from '../shared/protocol';
import { renderPrizeVoucherDataUrl } from '../shared/voucher';

/**
 * Orchestrates the iconic floating frosted-white Prize Reveal Card from the reference video:
 * 1. Frosted card slides in cleanly over the cabinet
 * 2. Matching-color 3D-shaded capsule bounces in with glowing equator crack
 * 3. Top & bottom hemispheres split apart to unveil the crisp Prize Voucher
 * 4. Player tag, "Congratulations!", prize title, and claim code animate in
 */
export class PrizeRevealOverlay {
  private root: HTMLElement;
  private cardEl: HTMLElement;
  private confettiEl: HTMLElement;
  private capsuleWrap: HTMLElement;
  private capTop: HTMLElement;
  private capBottom: HTMLElement;
  private voucherFrame: HTMLElement;
  private voucherImg: HTMLImageElement;
  private voTitle: HTMLElement;
  private voSub: HTMLElement;
  private voRarity: HTMLElement;
  private playerTagEl: HTMLElement;
  private rarityPillEl: HTMLElement;
  private prizeTitleEl: HTMLElement;
  private prizeSubEl: HTMLElement;
  private claimCodeEl: HTMLElement;
  private phoneHintEl: HTMLElement;
  private dismissBtn: HTMLButtonElement;
  private timers: number[] = [];
  private onDismissCb: (() => void) | null = null;
  private onCrackCb: (() => void) | null = null;

  constructor(root: HTMLElement, onDismiss: () => void, onCrack: () => void) {
    this.root = root;
    this.onDismissCb = onDismiss;
    this.onCrackCb = onCrack;

    this.cardEl = root.querySelector('[data-reveal-card]') as HTMLElement;
    this.confettiEl = root.querySelector('[data-reveal-confetti]') as HTMLElement;
    this.capsuleWrap = root.querySelector('[data-reveal-capsule]') as HTMLElement;
    this.capTop = root.querySelector('[data-cap-top]') as HTMLElement;
    this.capBottom = root.querySelector('[data-cap-bottom]') as HTMLElement;
    this.voucherFrame = root.querySelector('[data-voucher-frame]') as HTMLElement;
    this.voucherImg = root.querySelector('[data-voucher-img]') as HTMLImageElement;
    this.voTitle = root.querySelector('[data-vo-title]') as HTMLElement;
    this.voSub = root.querySelector('[data-vo-sub]') as HTMLElement;
    this.voRarity = root.querySelector('[data-vo-rarity]') as HTMLElement;
    this.playerTagEl = root.querySelector('[data-player-tag]') as HTMLElement;
    this.rarityPillEl = root.querySelector('[data-rarity-pill]') as HTMLElement;
    this.prizeTitleEl = root.querySelector('[data-prize-title]') as HTMLElement;
    this.prizeSubEl = root.querySelector('[data-prize-sub]') as HTMLElement;
    this.claimCodeEl = root.querySelector('[data-claim-code]') as HTMLElement;
    this.phoneHintEl = root.querySelector('[data-phone-hint]') as HTMLElement;
    this.dismissBtn = root.querySelector('[data-reveal-dismiss]') as HTMLButtonElement;

    this.dismissBtn.addEventListener('click', () => this.hide());
  }

  public show(record: WinRecord, phoneConnected: boolean): void {
    this.clearTimers();

    const { prize, claimCode, playerName } = record;
    const hasPhoto = Boolean(prize.photoUrl);
    this.voucherFrame.classList.toggle('has-photo', hasPhoto);
    this.voucherImg.src = prize.photoUrl ?? renderPrizeVoucherDataUrl(prize);
    this.voucherImg.alt = prize.name;
    this.voTitle.textContent = prize.name;
    this.voSub.textContent = prize.subtitle;
    this.voRarity.textContent = `★ ${prize.rarity.toUpperCase()}`;
    this.voRarity.dataset.rarity = prize.rarity;
    this.playerTagEl.textContent = `${playerName} · P1`;
    this.rarityPillEl.textContent = prize.rarity.toUpperCase();
    this.rarityPillEl.dataset.rarity = prize.rarity;
    this.prizeTitleEl.textContent = prize.name;
    this.prizeSubEl.textContent = prize.subtitle;
    this.claimCodeEl.textContent = claimCode;
    this.phoneHintEl.textContent = phoneConnected
      ? 'Claim code sent directly to your phone'
      : 'Present this claim code at the prize desk';

    this.cardEl.style.setProperty('--prize-accent', prize.capsuleCss);
    this.capsuleWrap.style.setProperty('--cap-color', prize.capsuleCss);
    this.capTop.style.setProperty('--cap-color', prize.capsuleCss);
    this.capBottom.style.setProperty('--cap-color', prize.capsuleCss);
    this.confettiEl.innerHTML = '';

    this.root.classList.remove('stage-cracking', 'stage-open', 'stage-done');
    this.root.classList.add('visible');
    this.root.setAttribute('aria-hidden', 'false');

    // Stage 1 -> Cracking tension pulse
    this.timers.push(
      window.setTimeout(() => {
        this.root.classList.add('stage-cracking');
      }, 220),
    );

    // Stage 2 -> Capsule splits open, confetti sparks & voucher emerges!
    this.timers.push(
      window.setTimeout(() => {
        this.root.classList.add('stage-open');
        this.spawnConfetti(prize.capsuleCss, prize.accentCss);
        this.onCrackCb?.();
      }, 720),
    );

    // Stage 3 -> Hemispheres fade, congratulations & claim ticket lock in
    this.timers.push(
      window.setTimeout(() => {
        this.root.classList.add('stage-done');
        this.dismissBtn.focus();
      }, 1150),
    );
  }

  private spawnConfetti(primary: string, accent: string): void {
    const palette = [primary, accent, '#38f3ff', '#fef08a', '#ffffff'];
    this.confettiEl.innerHTML = '';
    for (let i = 0; i < 26; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-bit';
      const angle = (i / 26) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const dist = 75 + Math.random() * 115;
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist - 28;
      p.style.setProperty('--tx', `${tx.toFixed(1)}px`);
      p.style.setProperty('--ty', `${ty.toFixed(1)}px`);
      p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 520)}deg`);
      p.style.background = palette[i % palette.length];
      p.style.animationDelay = `${(Math.random() * 0.08).toFixed(2)}s`;
      this.confettiEl.appendChild(p);
    }
  }

  public hide(): void {
    if (!this.root.classList.contains('visible')) return;
    this.clearTimers();
    this.root.classList.remove('visible', 'stage-cracking', 'stage-open', 'stage-done');
    this.root.setAttribute('aria-hidden', 'true');
    this.onDismissCb?.();
  }

  public isVisible(): boolean {
    return this.root.classList.contains('visible');
  }

  private clearTimers(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
  }
}
