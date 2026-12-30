import type { WinRecord } from '../shared/protocol';
import { renderPrizeVoucherDataUrl } from '../shared/voucher';

export class PrizeRevealOverlay {
  private root: HTMLElement;
  private cardEl: HTMLElement;
  private confettiEl: HTMLElement;
  private capsuleWrap: HTMLElement;
  private capTop: HTMLElement;
  private capBottom: HTMLElement;
  private voucherImg: HTMLImageElement;
  private playerTagEl: HTMLElement;
  private rarityPillEl: HTMLElement;
  private prizeTitleEl: HTMLElement;
  private claimCodeEl: HTMLElement;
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
    this.voucherImg = root.querySelector('[data-voucher-img]') as HTMLImageElement;
    this.playerTagEl = root.querySelector('[data-player-tag]') as HTMLElement;
    this.rarityPillEl = root.querySelector('[data-rarity-pill]') as HTMLElement;
    this.prizeTitleEl = root.querySelector('[data-prize-title]') as HTMLElement;
    this.claimCodeEl = root.querySelector('[data-claim-code]') as HTMLElement;
    this.dismissBtn = root.querySelector('[data-reveal-dismiss]') as HTMLButtonElement;

    this.dismissBtn.addEventListener('click', () => this.hide());
  }

  public show(record: WinRecord, _phoneConnected: boolean): void {
    this.clearTimers();

    const { prize, claimCode, playerName } = record;
    this.voucherImg.src = prize.photoUrl ?? renderPrizeVoucherDataUrl(prize);
    this.voucherImg.alt = prize.name;
    this.playerTagEl.textContent = playerName;
    this.rarityPillEl.textContent = prize.rarity.toUpperCase();
    this.rarityPillEl.dataset.rarity = prize.rarity;
    this.prizeTitleEl.textContent = prize.name;
    this.claimCodeEl.textContent = claimCode;

    this.cardEl.style.setProperty('--prize-accent', prize.capsuleCss);
    this.capsuleWrap.style.setProperty('--cap-color', prize.capsuleCss);
    this.capTop.style.setProperty('--cap-color', prize.capsuleCss);
    this.capBottom.style.setProperty('--cap-color', prize.capsuleCss);
    this.confettiEl.innerHTML = '';

    this.root.classList.remove('stage-cracking', 'stage-open', 'stage-done');
    this.root.classList.add('visible');
    this.root.setAttribute('aria-hidden', 'false');

    this.timers.push(
      window.setTimeout(() => {
        this.root.classList.add('stage-cracking');
      }, 220),
    );

    this.timers.push(
      window.setTimeout(() => {
        this.root.classList.add('stage-open');
        this.spawnConfetti(prize.capsuleCss, prize.accentCss);
        this.onCrackCb?.();
      }, 720),
    );

    this.timers.push(
      window.setTimeout(() => {
        this.root.classList.add('stage-done');
        this.dismissBtn.focus();
      }, 1150),
    );
  }

  private spawnConfetti(primary: string, accent: string): void {
    const palette = [primary, accent, '#18181b', '#d4d4d8'];
    this.confettiEl.innerHTML = '';
    for (let i = 0; i < 20; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-bit';
      const angle = (i / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const dist = 70 + Math.random() * 100;
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist - 24;
      p.style.setProperty('--tx', `${tx.toFixed(1)}px`);
      p.style.setProperty('--ty', `${ty.toFixed(1)}px`);
      p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 480)}deg`);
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
