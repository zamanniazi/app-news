import { CanvasStyleConfig, Channel, PostContent } from './types';

// Helper: Word wrap on canvas and return array of lines
export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text) return [];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (let n = 0; n < words.length; n++) {
    const word = words[n];
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

// Draw a rounded rectangle path
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Logo image cache
const logoCache: Record<string, HTMLImageElement> = {};

export function drawCanvasPost(
  canvas: HTMLCanvasElement,
  content: PostContent,
  config: CanvasStyleConfig,
  uploadedImage: HTMLImageElement | null,
  activeChannel: Channel | null,
  onLogoLoaded?: () => void
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width; // 1080
  const H = canvas.height; // 1920

  // Enable highest quality image filtering and smoothing
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Clear canvas
  ctx.clearRect(0, 0, W, H);

  // Background
  ctx.fillStyle = config.bgColor || '#0B0D10';
  ctx.fillRect(0, 0, W, H);

  const isDark = config.panelTheme === 'dark' || config.panelTheme === 'obsidian' || config.panelTheme === 'tinted';
  const headingColor = config.autoColors
    ? isDark
      ? '#F8FAFC'
      : '#0F172A'
    : config.headingColor;
  const bodyColor = config.autoColors
    ? isDark
      ? '#CBD5E1'
      : '#334155'
    : config.bodyColor;
  const accent = config.accentColor || '#D6293D';

  // Helper to draw image in specified box with sharp scaling
  const drawImageInBox = (
    targetX: number,
    targetY: number,
    targetW: number,
    targetH: number
  ) => {
    if (!uploadedImage || !uploadedImage.complete || uploadedImage.naturalWidth === 0) {
      // Placeholder gradient
      const grad = ctx.createLinearGradient(targetX, targetY, targetX, targetY + targetH);
      grad.addColorStop(0, '#1E293B');
      grad.addColorStop(1, '#0F172A');
      ctx.fillStyle = grad;
      ctx.fillRect(targetX, targetY, targetW, targetH);

      ctx.fillStyle = '#64748B';
      ctx.font = '600 36px Inter';
      ctx.textAlign = 'center';
      ctx.fillText('Select or Upload News Photo', targetX + targetW / 2, targetY + targetH / 2);
      return;
    }

    const iw = uploadedImage.naturalWidth || uploadedImage.width;
    const ih = uploadedImage.naturalHeight || uploadedImage.height;
    const baseScale = Math.max(targetW / iw, targetH / ih);
    const scale = baseScale * (config.imgZoom || 1.0);

    const sw = targetW / scale;
    const sh = targetH / scale;

    const maxOffX = Math.max(0, (iw - sw) / 2);
    const maxOffY = Math.max(0, (ih - sh) / 2);

    let sx = (iw - sw) / 2 + ((config.imgPosX || 0) / 50) * maxOffX;
    let sy = (ih - sh) / 2 + ((config.imgPosY || 0) / 50) * maxOffY;

    sx = Math.max(0, Math.min(iw - sw, sx));
    sy = Math.max(0, Math.min(ih - sh, sy));

    try {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(uploadedImage, sx, sy, sw, sh, targetX, targetY, targetW, targetH);
      ctx.restore();
    } catch (e) {
      console.warn('Canvas tainted or draw error:', e);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(targetX, targetY, targetW, targetH);
    }
  };

  // ----------------------------------------------------
  // TEMPLATE 1: CLASSIC EDITORIAL SPLIT (Top photo, bottom solid panel)
  // ----------------------------------------------------
  if (config.template === 'classic-split') {
    const imgRatio = Math.max(0.20, Math.min(0.65, config.imgHeightRatio ?? 0.38));
    const imgAreaH = Math.round(H * imgRatio);
    const panelH = H - imgAreaH;

    // Draw Image
    drawImageInBox(0, 0, W, imgAreaH);

    // Gradient fade at bottom of image
    const fadeH = 140;
    const fade = ctx.createLinearGradient(0, imgAreaH - fadeH, 0, imgAreaH);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    const panelBg = isDark ? (config.panelTheme === 'obsidian' ? '#07080A' : '#101216') : '#FAFAF8';
    fade.addColorStop(1, panelBg);
    ctx.fillStyle = fade;
    ctx.fillRect(0, imgAreaH - fadeH, W, fadeH);

    // Bottom Panel
    ctx.fillStyle = panelBg;
    ctx.fillRect(0, imgAreaH, W, panelH);

    // Signature Accent Bar on left
    ctx.fillStyle = accent;
    ctx.fillRect(0, imgAreaH, 14, panelH);

    const padX = 64;
    // Cursor starts directly with Headline (Category and Date removed)
    let cursorY = imgAreaH + 48;

    // Measure and Auto-Scale Headline & Explanation Body
    const maxTextW = W - padX * 2 - 20;
    let headSize = config.headingFontSize || 68;
    let bodySize = config.bodyFontSize || 42;

    // Heading Wrap
    ctx.font = `700 ${headSize}px '${config.headingFont || 'Oswald'}'`;
    const headingUpper = (content.heading || 'СИЗНИНГ САРЛАВҲА ШУ ЕРДА').toUpperCase();
    let headLines = wrapCanvasText(ctx, headingUpper, maxTextW);

    // If too many lines, scale down slightly
    if (headLines.length > 5 && headSize > 48) {
      headSize = Math.max(44, headSize - 12);
      ctx.font = `700 ${headSize}px '${config.headingFont || 'Oswald'}'`;
      headLines = wrapCanvasText(ctx, headingUpper, maxTextW);
    }

    const headLH = Math.round(headSize * 1.16);
    ctx.fillStyle = headingColor;
    ctx.textAlign = 'left';
    for (let i = 0; i < headLines.length; i++) {
      ctx.fillText(headLines[i], padX, cursorY + (i + 1) * headLH - 8);
    }
    cursorY += headLines.length * headLH + 32;

    // Subtle divider accent line
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(padX, cursorY - 14);
    ctx.lineTo(padX + 180, cursorY - 14);
    ctx.stroke();

    // Body / Explanation Wrap
    ctx.font = `400 ${bodySize}px 'Inter'`;
    const bodyText = content.body || 'Янгиликлар тафсилоти ва расмий баёнотлар шу ерда кўринади.';
    let bodyLines = wrapCanvasText(ctx, bodyText, maxTextW);

    // Auto fit body
    const bodyLH = Math.round(bodySize * 1.36);
    const remainingH = H - cursorY - 60;
    if (bodyLines.length * bodyLH > remainingH && bodySize > 30) {
      bodySize = Math.max(28, bodySize - 8);
      ctx.font = `400 ${bodySize}px 'Inter'`;
      bodyLines = wrapCanvasText(ctx, bodyText, maxTextW);
    }

    ctx.fillStyle = bodyColor;
    for (let i = 0; i < bodyLines.length; i++) {
      if (cursorY + (i + 1) * bodyLH < H - 40) {
        ctx.fillText(bodyLines[i], padX, cursorY + (i + 1) * bodyLH);
      }
    }
  }

  // ----------------------------------------------------
  // TEMPLATE 2: CINEMATIC FULL-BLEED (Full screen photo + bottom gradient overlay)
  // ----------------------------------------------------
  else if (config.template === 'cinematic-full') {
    // Full image
    drawImageInBox(0, 0, W, H);

    const imgRatio = Math.max(0.20, Math.min(0.65, config.imgHeightRatio ?? 0.38));
    const startY = Math.round(H * imgRatio);

    // Multi-stop heavy bottom gradient
    const grad = ctx.createLinearGradient(0, startY - 100, 0, H);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.3, 'rgba(11,13,16,0.72)');
    grad.addColorStop(0.6, 'rgba(11,13,16,0.94)');
    grad.addColorStop(1, '#0B0D10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Vignette top safe gradient
    const topGrad = ctx.createLinearGradient(0, 0, 0, 240);
    topGrad.addColorStop(0, 'rgba(0,0,0,0.7)');
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 240);

    const padX = 64;
    // Cursor starts based on imgRatio
    let cursorY = startY + 40;

    const maxTextW = W - padX * 2;
    let headSize = config.headingFontSize || 70;
    ctx.font = `800 ${headSize}px '${config.headingFont || 'Montserrat'}'`;
    const headingUpper = (content.heading || 'ТЕЗКОР ВА МУҲИМ ХАБАР').toUpperCase();
    const headLines = wrapCanvasText(ctx, headingUpper, maxTextW);
    const headLH = Math.round(headSize * 1.15);

    // Glowing subtle shadow for cinematic punch
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    for (let i = 0; i < headLines.length; i++) {
      ctx.fillText(headLines[i], padX, cursorY + (i + 1) * headLH - 8);
    }
    ctx.restore();
    cursorY += headLines.length * headLH + 32;

    // Body / Explanation
    let bodySize = config.bodyFontSize || 42;
    ctx.font = `400 ${bodySize}px 'Inter'`;
    const bodyText = content.body || 'Янгиликлар тафсилоти ва воқеалар ривожи.';
    const bodyLines = wrapCanvasText(ctx, bodyText, maxTextW);
    const bodyLH = Math.round(bodySize * 1.34);

    ctx.fillStyle = '#E2E8F0';
    for (let i = 0; i < bodyLines.length; i++) {
      if (cursorY + (i + 1) * bodyLH < H - 50) {
        ctx.fillText(bodyLines[i], padX, cursorY + (i + 1) * bodyLH);
      }
    }
  }

  // ----------------------------------------------------
  // TEMPLATE 3: BREAKING NEWS CYBER FLASH
  // ----------------------------------------------------
  else if (config.template === 'breaking-news') {
    const imgRatio = Math.max(0.20, Math.min(0.65, config.imgHeightRatio ?? 0.36));
    const imgAreaH = Math.round(H * imgRatio);

    // Top Breaking News Flash Banner
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 84);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 36px Bebas Neue, Oswald';
    ctx.textAlign = 'center';
    ctx.letterSpacing = '2px';
    ctx.fillText('⚡ ТЕЗКОР ХАБАРЛАР · BREAKING NEWS ⚡', W / 2, 54);

    // Image
    drawImageInBox(0, 84, W, imgAreaH);

    // Sharp diagonal divider
    ctx.beginPath();
    ctx.moveTo(0, 84 + imgAreaH);
    ctx.lineTo(W, 84 + imgAreaH - 30);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = isDark ? '#0D0F12' : '#FFFFFF';
    ctx.fill();

    // Red neon side stripe
    ctx.fillStyle = accent;
    ctx.fillRect(0, 84 + imgAreaH - 30, 16, H);

    // Outer framing border
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);

    const padX = 64;
    let cursorY = 84 + imgAreaH + 44;

    // Heading
    let headSize = config.headingFontSize || 72;
    ctx.font = `800 ${headSize}px '${config.headingFont || 'Bebas Neue'}'`;
    const headingUpper = (content.heading || 'МУҲИМ ВОҚЕА ЮЗ БЕРДИ').toUpperCase();
    const headLines = wrapCanvasText(ctx, headingUpper, W - padX * 2);
    const headLH = Math.round(headSize * 1.12);

    ctx.fillStyle = headingColor;
    ctx.textAlign = 'left';
    for (let i = 0; i < headLines.length; i++) {
      ctx.fillText(headLines[i], padX, cursorY + (i + 1) * headLH - 8);
    }
    cursorY += headLines.length * headLH + 32;

    // Body / Explanation
    let bodySize = config.bodyFontSize || 42;
    ctx.font = `500 ${bodySize}px 'Inter'`;
    const bodyLines = wrapCanvasText(ctx, content.body || 'Батафсил маълумот ва расмий хабарлар.', W - padX * 2);
    const bodyLH = Math.round(bodySize * 1.34);

    ctx.fillStyle = bodyColor;
    for (let i = 0; i < bodyLines.length; i++) {
      if (cursorY + (i + 1) * bodyLH < H - 60) {
        ctx.fillText(bodyLines[i], padX, cursorY + (i + 1) * bodyLH);
      }
    }
  }

  // ----------------------------------------------------
  // TEMPLATE 4: MODERNIST MAGAZINE (Framed card with clean aesthetics)
  // ----------------------------------------------------
  else if (config.template === 'modern-magazine') {
    const framePad = 36;
    const cardX = framePad;
    const cardY = framePad;
    const cardW = W - framePad * 2;
    const cardH = H - framePad * 2;

    // Background Card
    roundRect(ctx, cardX, cardY, cardW, cardH, 24);
    ctx.fillStyle = isDark ? '#14181E' : '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner Image Card
    const imgRatio = Math.max(0.20, Math.min(0.60, config.imgHeightRatio ?? 0.38));
    const innerImgH = Math.round(cardH * imgRatio);
    ctx.save();
    roundRect(ctx, cardX + 24, cardY + 24, cardW - 48, innerImgH, 18);
    ctx.clip();
    drawImageInBox(cardX + 24, cardY + 24, cardW - 48, innerImgH);
    ctx.restore();

    const padX = cardX + 44;
    // Cursor starts directly with Headline
    let cursorY = cardY + 24 + innerImgH + 48;

    // Heading
    let headSize = config.headingFontSize || 64;
    ctx.font = `700 ${headSize}px '${config.headingFont || 'Plus Jakarta Sans'}'`;
    const headingText = content.heading || 'Ўзбекистонда ва дунёда энг муҳим воқеалар';
    const headLines = wrapCanvasText(ctx, headingText, cardW - 88);
    const headLH = Math.round(headSize * 1.18);

    ctx.fillStyle = headingColor;
    ctx.textAlign = 'left';
    for (let i = 0; i < headLines.length; i++) {
      ctx.fillText(headLines[i], padX, cursorY + (i + 1) * headLH - 8);
    }
    cursorY += headLines.length * headLH + 32;

    // Body / Explanation
    let bodySize = config.bodyFontSize || 40;
    ctx.font = `400 ${bodySize}px 'Inter'`;
    const bodyLines = wrapCanvasText(ctx, content.body || 'Асосий тафсилотлар ва воқеалар ривожи.', cardW - 88);
    const bodyLH = Math.round(bodySize * 1.36);

    ctx.fillStyle = bodyColor;
    for (let i = 0; i < bodyLines.length; i++) {
      if (cursorY + (i + 1) * bodyLH < cardY + cardH - 40) {
        ctx.fillText(bodyLines[i], padX, cursorY + (i + 1) * bodyLH);
      }
    }
  }

  // ----------------------------------------------------
  // TEMPLATE 5: FLOATING GLASS CARD (Backdrop blur + floating news module)
  // ----------------------------------------------------
  else if (config.template === 'floating-glass') {
    // Full Image background
    drawImageInBox(0, 0, W, H);

    // Dark dim overlay
    ctx.fillStyle = 'rgba(11, 13, 16, 0.45)';
    ctx.fillRect(0, 0, W, H);

    // Floating Glass Card in lower section
    const imgRatio = Math.max(0.20, Math.min(0.60, config.imgHeightRatio ?? 0.38));
    const cardPad = 48;
    const cardX = cardPad;
    const cardY = H * imgRatio;
    const cardW = W - cardPad * 2;
    const cardH = H - cardY - cardPad;

    ctx.save();
    roundRect(ctx, cardX, cardY, cardW, cardH, 28);
    ctx.fillStyle = isDark ? 'rgba(16, 20, 26, 0.92)' : 'rgba(255, 255, 255, 0.94)';
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top Accent line inside card
    roundRect(ctx, cardX + 36, cardY + 24, 72, 8, 4);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.restore();

    const padX = cardX + 44;
    // Cursor starts directly with Headline
    let cursorY = cardY + 60;

    // Heading
    let headSize = config.headingFontSize || 66;
    ctx.font = `700 ${headSize}px '${config.headingFont || 'Oswald'}'`;
    const headingText = (content.heading || 'МУҲИМ ТЕЗКОР БАЁНОТ').toUpperCase();
    const headLines = wrapCanvasText(ctx, headingText, cardW - 88);
    const headLH = Math.round(headSize * 1.15);

    ctx.fillStyle = headingColor;
    ctx.textAlign = 'left';
    for (let i = 0; i < headLines.length; i++) {
      ctx.fillText(headLines[i], padX, cursorY + (i + 1) * headLH - 8);
    }
    cursorY += headLines.length * headLH + 30;

    // Body / Explanation
    let bodySize = config.bodyFontSize || 40;
    ctx.font = `400 ${bodySize}px 'Inter'`;
    const bodyLines = wrapCanvasText(ctx, content.body || 'Тезкор хабарлар марказидан сўнгги маълумотлар.', cardW - 88);
    const bodyLH = Math.round(bodySize * 1.34);

    ctx.fillStyle = bodyColor;
    for (let i = 0; i < bodyLines.length; i++) {
      if (cursorY + (i + 1) * bodyLH < cardY + cardH - 30) {
        ctx.fillText(bodyLines[i], padX, cursorY + (i + 1) * bodyLH);
      }
    }
  }

  // ----------------------------------------------------
  // TEMPLATE 6: SPLIT DUAL-TONE GRAPHIC (Bold color-block contrast)
  // ----------------------------------------------------
  else {
    const imgRatio = Math.max(0.20, Math.min(0.65, config.imgHeightRatio ?? 0.38));
    const splitY = Math.round(H * imgRatio);
    drawImageInBox(0, 0, W, splitY);

    // Accent separation strip
    ctx.fillStyle = accent;
    ctx.fillRect(0, splitY - 8, W, 16);

    ctx.fillStyle = isDark ? '#0C0E12' : '#F1F5F9';
    ctx.fillRect(0, splitY + 8, W, H - splitY - 8);

    const padX = 64;
    // Cursor starts directly with Headline
    let cursorY = splitY + 48;

    let headSize = config.headingFontSize || 70;
    ctx.font = `800 ${headSize}px '${config.headingFont || 'Montserrat'}'`;
    const headLines = wrapCanvasText(ctx, (content.heading || 'САРЛАВҲА').toUpperCase(), W - padX * 2);
    const headLH = Math.round(headSize * 1.14);

    ctx.fillStyle = headingColor;
    ctx.textAlign = 'left';
    for (let i = 0; i < headLines.length; i++) {
      ctx.fillText(headLines[i], padX, cursorY + (i + 1) * headLH - 8);
    }
    cursorY += headLines.length * headLH + 34;

    let bodySize = config.bodyFontSize || 42;
    ctx.font = `400 ${bodySize}px 'Inter'`;
    const bodyLines = wrapCanvasText(ctx, content.body || 'Хабар матни ва тафсилотлар шу ерда жойлашади.', W - padX * 2);
    const bodyLH = Math.round(bodySize * 1.34);

    ctx.fillStyle = bodyColor;
    for (let i = 0; i < bodyLines.length; i++) {
      if (cursorY + (i + 1) * bodyLH < H - 40) {
        ctx.fillText(bodyLines[i], padX, cursorY + (i + 1) * bodyLH);
      }
    }
  }

  // ----------------------------------------------------
  // CHANNEL BRANDING BADGE (Top-Left Safe Zone or Custom)
  // ----------------------------------------------------
  if (activeChannel) {
    const badgeX = config.badgePosition === 'top-right' ? W - 380 : 40;
    const badgeY = 48;

    const drawPillBadge = (logoImg: HTMLImageElement | null) => {
      ctx.save();
      ctx.font = '600 30px Inter';
      const nameWidth = ctx.measureText(activeChannel.name).width;
      const pillW = 60 + nameWidth + 28;
      const pillH = 64;
      const radius = pillH / 2;

      // Pill Background
      roundRect(ctx, badgeX, badgeY, pillW, pillH, radius);
      if (config.badgeStyle === 'solid-accent') {
        ctx.fillStyle = accent;
      } else if (config.badgeStyle === 'minimal') {
        ctx.fillStyle = 'rgba(11, 13, 16, 0.88)';
      } else {
        ctx.fillStyle = 'rgba(11, 13, 16, 0.72)';
      }
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Channel Logo / Avatar circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(badgeX + radius, badgeY + radius, radius - 8, 0, Math.PI * 2);
      ctx.clip();
      if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
        ctx.drawImage(logoImg, badgeX + 8, badgeY + 8, pillH - 16, pillH - 16);
      } else {
        ctx.fillStyle = '#334155';
        ctx.fillRect(badgeX, badgeY, pillH, pillH);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 26px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(activeChannel.name.slice(0, 1).toUpperCase(), badgeX + radius, badgeY + radius + 9);
      }
      ctx.restore();

      // Channel Name
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 30px Inter';
      ctx.textAlign = 'left';
      ctx.fillText(activeChannel.name, badgeX + 62, badgeY + pillH / 2 + 10);

      ctx.restore();
    };

    if (activeChannel.logo) {
      if (logoCache[activeChannel.id]) {
        drawPillBadge(logoCache[activeChannel.id]);
      } else {
        const img = new Image();
        img.onload = () => {
          logoCache[activeChannel.id] = img;
          if (onLogoLoaded) onLogoLoaded();
        };
        img.src = activeChannel.logo;
      }
    } else {
      drawPillBadge(null);
    }
  }
}
