import type { PrizeDef } from './prizes';

/**
 * Renders a luxury studio-lit high-DPI prize voucher graphic (pure 2D Canvas, zero Three.js dependency)
 * with layered metallic lighting, studio podium reflections, foil ribbon accents, and crisp typography.
 */
export function renderPrizeVoucherDataUrl(prize: PrizeDef): string {
  const w = 800;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep luxury satin gradient base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, prize.cardBgStart);
  bg.addColorStop(0.55, prize.cardBgEnd);
  bg.addColorStop(1, '#070c18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural radial vignette + studio key glow behind product
  const studioGlow = ctx.createRadialGradient(w * 0.72, h * 0.48, 12, w * 0.72, h * 0.48, 290);
  studioGlow.addColorStop(0, `${prize.accentCss}66`);
  studioGlow.addColorStop(0.42, `${prize.capsuleCss}2e`);
  studioGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = studioGlow;
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed diagonal light sheen across top-left
  const sheen = ctx.createLinearGradient(0, 0, w * 0.75, h * 0.85);
  sheen.addColorStop(0, 'rgba(255,255,255,0.11)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0.07)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Precision micro-dot luxury texture in top-right quadrant
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let gx = 420; gx < w - 24; gx += 18) {
    for (let gy = 28; gy < 210; gy += 18) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sweeping twin metallic gold & accent silk ribbons along lower edge
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, h * 0.84);
  ctx.bezierCurveTo(w * 0.28, h * 0.7, w * 0.62, h * 1.04, w, h * 0.72);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  const ribbonBack = ctx.createLinearGradient(0, h * 0.72, w, h);
  ribbonBack.addColorStop(0, `${prize.accentCss}55`);
  ribbonBack.addColorStop(0.5, '#fde68a99');
  ribbonBack.addColorStop(1, `${prize.capsuleCss}88`);
  ctx.fillStyle = ribbonBack;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, h * 0.91);
  ctx.bezierCurveTo(w * 0.34, h * 0.79, w * 0.66, h * 1.03, w, h * 0.82);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  const ribbonFront = ctx.createLinearGradient(0, h * 0.8, w, h);
  ribbonFront.addColorStop(0, '#f59e0b');
  ribbonFront.addColorStop(0.42, '#fef3c7');
  ribbonFront.addColorStop(0.72, prize.accentCss);
  ribbonFront.addColorStop(1, '#b45309');
  ctx.fillStyle = ribbonFront;
  ctx.fill();
  ctx.restore();

  // Soft studio bokeh particles
  for (let i = 0; i < 20; i++) {
    const sx = ((i * 113 + 37) % (w - 60)) + 30;
    const sy = ((i * 67 + 29) % (h - 120)) + 26;
    const r = (i % 4) * 1.4 + 1.2;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(254, 240, 138, 0.35)' : 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top-left official gift emblem + VOUCHER PRIZE tag
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  roundRect(ctx, 38, 34, 224, 38, 19);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Tiny crisp gift icon inside badge
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 46, 14, 12);
  ctx.beginPath();
  ctx.moveTo(61, 46);
  ctx.lineTo(61, 58);
  ctx.moveTo(52, 46);
  ctx.lineTo(70, 46);
  ctx.stroke();

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL PRIZE VOUCHER', 78, 57);

  // Top-right metallic rarity pill
  const rarityStyles: Record<string, [string, string, string]> = {
    common: ['#cbd5e1', '#94a3b8', '#0f172a'],
    rare: ['#7dd3fc', '#0284c7', '#041c2c'],
    epic: ['#e9d5ff', '#9333ea', '#1e0638'],
    legendary: ['#fef08a', '#f59e0b', '#271300'],
  };
  const [rStart, rEnd, rText] = rarityStyles[prize.rarity] ?? rarityStyles.rare;
  const rGrad = ctx.createLinearGradient(w - 168, 34, w - 38, 70);
  rGrad.addColorStop(0, rStart);
  rGrad.addColorStop(1, rEnd);
  ctx.fillStyle = rGrad;
  roundRect(ctx, w - 168, 34, 130, 34, 17);
  ctx.fill();
  ctx.fillStyle = rText;
  ctx.font = '900 13px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`★ ${prize.rarity.toUpperCase()}`, w - 103, 56);
  ctx.textAlign = 'left';

  // Left-side editorial title & subtitle
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, -apple-system, sans-serif';

  const words = prize.name.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= 13) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  const startY = lines.length >= 3 ? 156 : 182;
  lines.slice(0, 3).forEach((ln, idx) => {
    ctx.fillText(ln, 40, startY + idx * 50);
  });
  ctx.restore();

  // Accent divider rule under title
  const ruleY = startY + Math.min(lines.length, 3) * 50 - 24;
  const ruleGrad = ctx.createLinearGradient(40, ruleY, 175, ruleY);
  ruleGrad.addColorStop(0, '#fde68a');
  ruleGrad.addColorStop(1, 'rgba(253,230,138,0)');
  ctx.fillStyle = ruleGrad;
  ctx.fillRect(40, ruleY, 135, 3.5);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(prize.subtitle, 40, ruleY + 34);

  // Studio-lit 3D product render on right side
  drawStudioProduct(ctx, prize.icon, w * 0.72, h * 0.54, prize.accentCss, prize.capsuleCss);

  // Double hairline foil frame border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 3;
  roundRect(ctx, 2, 2, w - 4, h - 4, 24);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(253, 230, 138, 0.16)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 12, 12, w - 24, h - 24, 18);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStudioProduct(
  ctx: CanvasRenderingContext2D,
  icon: PrizeDef['icon'],
  cx: number,
  cy: number,
  accent: string,
  primary: string,
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Illuminated dark-glass studio pedestal stage + soft floor reflection
  const stageHalo = ctx.createRadialGradient(0, 86, 10, 0, 86, 130);
  stageHalo.addColorStop(0, `${accent}aa`);
  stageHalo.addColorStop(0.55, `${primary}33`);
  stageHalo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = stageHalo;
  ctx.beginPath();
  ctx.ellipse(0, 86, 126, 32, 0, 0, Math.PI * 2);
  ctx.fill();

  const discGrad = ctx.createLinearGradient(-95, 72, 95, 96);
  discGrad.addColorStop(0, '#0f172a');
  discGrad.addColorStop(0.5, '#334155');
  discGrad.addColorStop(1, '#090f1d');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.ellipse(0, 84, 96, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 84, 96, 20, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Soft contact shadow directly under product
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 76, 68, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (icon) {
    case 'earbuds': {
      // Satin black charging case with gold bevel rim & twin metallic ear-hooks
      const caseGrad = ctx.createLinearGradient(-76, -12, 76, 72);
      caseGrad.addColorStop(0, '#334155');
      caseGrad.addColorStop(0.45, '#0f172a');
      caseGrad.addColorStop(1, '#020617');
      ctx.fillStyle = caseGrad;
      roundRect(ctx, -78, -8, 156, 82, 30);
      ctx.fill();

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Case lid seam + LED status indicator
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-74, 24);
      ctx.lineTo(74, 24);
      ctx.stroke();
      ctx.fillStyle = '#38f3ff';
      ctx.beginPath();
      ctx.arc(0, 38, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Twin sculpted open-ear buds floating above open case
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.scale(s, 1);
        const hookGrad = ctx.createLinearGradient(12, -74, 62, 10);
        hookGrad.addColorStop(0, '#f8fafc');
        hookGrad.addColorStop(0.5, '#94a3b8');
        hookGrad.addColorStop(1, '#334155');
        ctx.strokeStyle = hookGrad;
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(34, -32, 32, Math.PI * 0.92, Math.PI * 2.15);
        ctx.stroke();

        const podGrad = ctx.createRadialGradient(48, -22, 3, 52, -16, 18);
        podGrad.addColorStop(0, '#fef08a');
        podGrad.addColorStop(0.6, '#d97706');
        podGrad.addColorStop(1, '#78350f');
        ctx.fillStyle = podGrad;
        ctx.beginPath();
        ctx.arc(52, -16, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'camera': {
      // Retro instant mini camera with brushed cream body, metallic top plate & multi-coated glass lens
      const bodyGrad = ctx.createLinearGradient(-84, -56, 84, 72);
      bodyGrad.addColorStop(0, '#ffffff');
      bodyGrad.addColorStop(0.65, '#e2e8f0');
      bodyGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = bodyGrad;
      roundRect(ctx, -84, -54, 168, 124, 24);
      ctx.fill();

      // Textured leatherette grip band
      const bandGrad = ctx.createLinearGradient(-84, -10, 84, 34);
      bandGrad.addColorStop(0, primary);
      bandGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(-84, -10, 168, 42);

      // Flash window + viewfinder
      ctx.fillStyle = '#1e293b';
      roundRect(ctx, -66, -40, 32, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      roundRect(ctx, -62, -37, 24, 12, 3);
      ctx.fill();

      // Multi-ring precision glass lens
      const ringGrad = ctx.createLinearGradient(-40, -34, 48, 54);
      ringGrad.addColorStop(0, '#f8fafc');
      ringGrad.addColorStop(0.5, '#64748b');
      ringGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(8, 10, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090f1d';
      ctx.beginPath();
      ctx.arc(8, 10, 35, 0, Math.PI * 2);
      ctx.fill();

      const glassGrad = ctx.createRadialGradient(-2, 0, 4, 8, 10, 26);
      glassGrad.addColorStop(0, '#7dd3fc');
      glassGrad.addColorStop(0.45, '#1d4ed8');
      glassGrad.addColorStop(1, '#020617');
      ctx.fillStyle = glassGrad;
      ctx.beginPath();
      ctx.arc(8, 10, 24, 0, Math.PI * 2);
      ctx.fill();

      // Specular lens glint
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(-1, -1, 7, 4, -0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'watch': {
      // Sculpted fluoroelastomer strap + sapphire titanium bezel + glowing AMOLED dial
      const strapGrad = ctx.createLinearGradient(-28, -92, 28, 86);
      strapGrad.addColorStop(0, '#334155');
      strapGrad.addColorStop(0.5, '#1e293b');
      strapGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = strapGrad;
      roundRect(ctx, -28, -88, 56, 168, 16);
      ctx.fill();

      // Titanium case + side crown
      ctx.fillStyle = '#cbd5e1';
      roundRect(ctx, 48, -14, 12, 24, 4);
      ctx.fill();

      const bezelGrad = ctx.createLinearGradient(-54, -54, 54, 54);
      bezelGrad.addColorStop(0, '#f8fafc');
      bezelGrad.addColorStop(0.45, '#64748b');
      bezelGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = bezelGrad;
      ctx.beginPath();
      ctx.arc(0, -2, 56, 0, Math.PI * 2);
      ctx.fill();

      // Deep AMOLED screen + glowing fitness rings
      ctx.fillStyle = '#030917';
      ctx.beginPath();
      ctx.arc(0, -2, 47, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -2, 36, -Math.PI * 0.5, Math.PI * 1.15);
      ctx.stroke();

      ctx.strokeStyle = '#22ff88';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, -2, 28, -Math.PI * 0.5, Math.PI * 0.8);
      ctx.stroke();

      // Watch hands + glass reflection
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(0, -24);
      ctx.moveTo(0, -2);
      ctx.lineTo(18, 8);
      ctx.stroke();

      const gl = ctx.createLinearGradient(-34, -40, 20, 22);
      gl.addColorStop(0, 'rgba(255,255,255,0.28)');
      gl.addColorStop(0.45, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(0, -2, 45, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'steamer': {
      // Sleek matte-pearl ergonomic travel steamer with metallic nozzle plate & wisps of steam
      const handleGrad = ctx.createLinearGradient(-24, -10, 24, 72);
      handleGrad.addColorStop(0, '#f8fafc');
      handleGrad.addColorStop(0.6, '#cbd5e1');
      handleGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = handleGrad;
      roundRect(ctx, -20, -14, 40, 88, 18);
      ctx.fill();

      // Water reservoir window
      ctx.fillStyle = '#38bdf866';
      roundRect(ctx, -11, 22, 22, 36, 9);
      ctx.fill();

      // Contoured metallic steamer head
      const headGrad = ctx.createLinearGradient(-64, -64, 64, -12);
      headGrad.addColorStop(0, '#fb923c');
      headGrad.addColorStop(0.55, primary);
      headGrad.addColorStop(1, '#9a3412');
      ctx.fillStyle = headGrad;
      roundRect(ctx, -64, -60, 128, 52, 24);
      ctx.fill();

      // Chrome steam nozzle plate
      const plateGrad = ctx.createLinearGradient(-52, -56, 52, -56);
      plateGrad.addColorStop(0, '#e2e8f0');
      plateGrad.addColorStop(0.5, '#ffffff');
      plateGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = plateGrad;
      roundRect(ctx, -50, -64, 100, 10, 5);
      ctx.fill();

      // Soft glowing steam plumes
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      for (const sx of [-28, 0, 28]) {
        ctx.beginPath();
        ctx.moveTo(sx, -72);
        ctx.quadraticCurveTo(sx + 10, -88, sx - 2, -104);
        ctx.stroke();
      }
      break;
    }

    case 'utensils': {
      // 3-piece forged brushed-titanium chef set with matte obsidian handles & gold collars
      const items = [-44, 0, 44];
      items.forEach((x, idx) => {
        // Handle
        const hGrad = ctx.createLinearGradient(x - 8, 6, x + 8, 68);
        hGrad.addColorStop(0, '#334155');
        hGrad.addColorStop(1, '#090f1d');
        ctx.fillStyle = hGrad;
        roundRect(ctx, x - 7, 4, 14, 66, 7);
        ctx.fill();

        // Gold ferrule collar
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(x - 7, 2, 14, 6);

        // Polished steel shaft & head
        const mGrad = ctx.createLinearGradient(x - 16, -74, x + 16, 4);
        mGrad.addColorStop(0, '#ffffff');
        mGrad.addColorStop(0.5, '#cbd5e1');
        mGrad.addColorStop(1, '#64748b');
        ctx.fillStyle = mGrad;
        ctx.fillRect(x - 3.5, -36, 7, 40);

        if (idx === 0) {
          // Slotted spatula head
          roundRect(ctx, x - 18, -78, 36, 46, 8);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          for (const sx of [-8, 0, 8]) ctx.fillRect(x + sx - 1.5, -68, 3, 24);
        } else if (idx === 1) {
          // Chef ladle / spoon
          ctx.beginPath();
          ctx.ellipse(x, -56, 19, 26, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Chef fork
          roundRect(ctx, x - 14, -76, 28, 42, 6);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x - 6, -78, 3.5, 22);
          ctx.fillRect(x + 2.5, -78, 3.5, 22);
        }
      });
      break;
    }

    case 'speaker': {
      // Cylindrical 360° acoustic mesh Bluetooth speaker with glowing bass passive radiator
      const bodyGrad = ctx.createLinearGradient(-56, -74, 56, 70);
      bodyGrad.addColorStop(0, '#475569');
      bodyGrad.addColorStop(0.35, '#1e293b');
      bodyGrad.addColorStop(1, '#090f1d');
      ctx.fillStyle = bodyGrad;
      roundRect(ctx, -56, -70, 112, 140, 28);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Subtle acoustic fabric weave lines
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1.5;
      for (let y = -54; y <= 54; y += 8) {
        ctx.beginPath();
        ctx.moveTo(-50, y);
        ctx.lineTo(50, y);
        ctx.stroke();
      }

      // Glowing woofer ring + brushed cone
      const ringGrad = ctx.createRadialGradient(0, 14, 18, 0, 14, 38);
      ringGrad.addColorStop(0, '#0f172a');
      ringGrad.addColorStop(0.72, primary);
      ringGrad.addColorStop(1, accent);
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(0, 14, 36, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090f1d';
      ctx.beginPath();
      ctx.arc(0, 14, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -36, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -36, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'tumbler': {
      // Tapered powder-coated insulated tumbler with brushed steel rim & specular vertical highlight
      const cupGrad = ctx.createLinearGradient(-44, -64, 44, 70);
      cupGrad.addColorStop(0, '#c4b5fd');
      cupGrad.addColorStop(0.32, primary);
      cupGrad.addColorStop(0.78, '#4c1d95');
      cupGrad.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = cupGrad;
      ctx.beginPath();
      ctx.moveTo(-44, -58);
      ctx.lineTo(44, -58);
      ctx.lineTo(34, 70);
      ctx.lineTo(-34, 70);
      ctx.closePath();
      ctx.fill();

      // Chrome vacuum lid + top rim
      const lidGrad = ctx.createLinearGradient(-48, -74, 48, -58);
      lidGrad.addColorStop(0, '#ffffff');
      lidGrad.addColorStop(0.5, '#cbd5e1');
      lidGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = lidGrad;
      roundRect(ctx, -47, -74, 94, 18, 7);
      ctx.fill();

      // Specular vertical glaze strip
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(-26, -54);
      ctx.lineTo(-14, -54);
      ctx.lineTo(-10, 66);
      ctx.lineTo(-20, 66);
      ctx.closePath();
      ctx.fill();

      // Metallic gold band accent
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-39, -10, 78, 12);
      break;
    }

    default: {
      // Luxury embossed gold-foil VIP Metal Card tilted slightly on studio pedestal
      ctx.save();
      ctx.rotate(-0.08);
      const cardGrad = ctx.createLinearGradient(-92, -52, 92, 54);
      cardGrad.addColorStop(0, '#fef08a');
      cardGrad.addColorStop(0.35, '#f59e0b');
      cardGrad.addColorStop(0.7, '#fde68a');
      cardGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = cardGrad;
      roundRect(ctx, -92, -52, 184, 108, 18);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Embossed EMV-style metallic chip
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      roundRect(ctx, -70, -24, 30, 22, 5);
      ctx.fill();

      ctx.fillStyle = '#1c1917';
      ctx.font = '900 34px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VIP PASS', 10, 14);
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillText('INSTANT BOOTH REWARD', 10, 36);
      ctx.restore();
      break;
    }
  }

  ctx.restore();
}
