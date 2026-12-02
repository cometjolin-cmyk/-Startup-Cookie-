export interface CookieSnapshotData {
  canvas: HTMLCanvasElement;
  cropX: number;
  cropY: number;
  cropSize: number;
}

export interface ChristmasCardPayload {
  to: string;
  message: string;
  from: string;
  snapshot: CookieSnapshotData;
}

export const DEFAULT_CHRISTMAS_MESSAGE =
  '願這塊親手烘焙的聖誕餅乾，為你帶來冬日裡最溫暖的甜香與笑容。祝你聖誕快樂，新年平安順心！';

function wrapChineseParagraphs(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.trim() === '') {
      lines.push('');
      continue;
    }

    let current = '';
    for (const char of Array.from(para)) {
      const candidate = current + char;
      if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = char;
      } else {
        current = candidate;
      }
    }
    if (current.length > 0) {
      lines.push(current);
    }
  }

  return lines;
}

function drawHollyCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rotationRad: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotationRad);

  // Two scalloped pine-green holly leaves
  const drawLeaf = (angle: number) => {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = '#2D5A4C';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(22, -16, 48, -6);
    ctx.quadraticCurveTo(36, 12, 54, 18);
    ctx.quadraticCurveTo(24, 24, 0, 0);
    ctx.fill();

    ctx.strokeStyle = 'rgba(253, 248, 242, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, 2);
    ctx.lineTo(38, 11);
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(-0.25);
  drawLeaf(1.05);

  // Three festive berry-red berries
  const berries: Array<[number, number, number]> = [
    [6, 6, 7.5],
    [18, 2, 6.5],
    [12, 16, 6.5],
  ];
  for (const [bx, by, br] of berries) {
    ctx.fillStyle = '#C84B31';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawGoldPostmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.24);

  const gold = '#C6922C';
  const goldLight = 'rgba(198, 146, 44, 0.22)';

  // Subtle gold stamp background tint
  ctx.fillStyle = 'rgba(253, 248, 242, 0.88)';
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = goldLight;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();

  // Outer solid + inner dashed rings
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 94, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Wavy cancellation stripes extending right
  ctx.lineWidth = 2.4;
  for (let row = -1; row <= 1; row++) {
    const baseY = row * 15;
    ctx.beginPath();
    for (let dx = 98; dx <= 158; dx += 4) {
      const wy = baseY + Math.sin(dx * 0.25) * 4;
      if (dx === 98) ctx.moveTo(dx, wy);
      else ctx.lineTo(dx, wy);
    }
    ctx.stroke();
  }

  // Stamp text
  ctx.fillStyle = gold;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '700 15px "Noto Sans TC", sans-serif';
  ctx.fillText('NORTH POLE', 0, -68);

  ctx.font = '700 18px "Zen Maru Gothic", "Noto Sans TC", sans-serif';
  ctx.fillText('DEC 25', 0, -12);

  ctx.font = '700 16px "Noto Sans TC", sans-serif';
  ctx.fillText('聖誕手作', 0, 14);

  ctx.font = '700 13px "Noto Sans TC", sans-serif';
  ctx.fillText('COOKIE STUDIO', 0, 68);

  ctx.restore();
}

/**
 * Composites an illustrated storybook Christmas greeting card on an offscreen 2D Canvas
 * combining the WebGL 3D cookie snapshot with festive borders, gold postmark, and Traditional Chinese text.
 */
export function renderChristmasCardCanvas(
  payload: ChristmasCardPayload,
): HTMLCanvasElement {
  const width = 1200;
  const height = 1560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // 1. Storybook warm cream paper background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#FDF8F2');
  bgGrad.addColorStop(0.55, '#FAF2E6');
  bgGrad.addColorStop(1, '#F3E7D7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle paper grain speckles
  for (let i = 0; i < 2400; i++) {
    const px = ((i * 7919) % 1200);
    const py = ((i * 104729) % 1560);
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(140, 88, 58, 0.03)' : 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(px, py, 2, 2);
  }

  // 2. Red & Green Christmas decorative border
  const margin = 44;
  const innerMargin = 62;

  // Outer berry-red & cream candy-stripe frame
  ctx.save();
  ctx.strokeStyle = '#C84B31';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(margin, margin, width - margin * 2, height - margin * 2, 42);
  ctx.stroke();

  ctx.strokeStyle = '#2D5A4C';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.roundRect(
    innerMargin,
    innerMargin,
    width - innerMargin * 2,
    height - innerMargin * 2,
    30,
  );
  ctx.stroke();
  ctx.restore();

  // Four holly corner ornaments
  drawHollyCorner(ctx, 74, 74, 0);
  drawHollyCorner(ctx, width - 74, 74, Math.PI / 2);
  drawHollyCorner(ctx, width - 74, height - 74, Math.PI);
  drawHollyCorner(ctx, 74, height - 74, -Math.PI / 2);

  // 3. Header Title
  ctx.fillStyle = '#2D5A4C';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 38px "Zen Maru Gothic", "Noto Sans TC", sans-serif';
  ctx.fillText('聖誕餅乾工坊 · 暖心祝福', width / 2, 130);

  ctx.fillStyle = '#8C583A';
  ctx.font = '500 18px "Noto Sans TC", sans-serif';
  ctx.fillText('MERRY CHRISTMAS & HAPPY NEW YEAR', width / 2, 170);

  // 4. Circular 3D Cookie Cameo Frame
  const frameCx = width / 2;
  const frameCy = 515;
  const frameR = 295;

  // Soft elevation shadow
  ctx.save();
  ctx.shadowColor = 'rgba(74, 46, 30, 0.22)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.arc(frameCx, frameCy, frameR + 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Clipped 3D Cookie WebGL snapshot
  ctx.save();
  ctx.beginPath();
  ctx.arc(frameCx, frameCy, frameR, 0, Math.PI * 2);
  ctx.clip();

  const { canvas: srcCanvas, cropX, cropY, cropSize } = payload.snapshot;
  ctx.drawImage(
    srcCanvas,
    cropX,
    cropY,
    cropSize,
    cropSize,
    frameCx - frameR,
    frameCy - frameR,
    frameR * 2,
    frameR * 2,
  );
  ctx.restore();

  // Double ring border around cookie cameo
  ctx.strokeStyle = '#C84B31';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(frameCx, frameCy, frameR + 4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#D9A63B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(frameCx, frameCy, frameR + 15, 0, Math.PI * 2);
  ctx.stroke();

  // 5. Golden Christmas Postmark Stamp overlapping bottom-right of cameo
  drawGoldPostmark(ctx, frameCx + 245, frameCy + 210);

  // 6. Letter Message Area (To / Message / From)
  const cardBoxX = 128;
  const cardBoxY = 875;
  const cardBoxW = width - 256;
  const cardBoxH = 535;

  ctx.save();
  ctx.fillStyle = 'rgba(255, 253, 249, 0.86)';
  ctx.strokeStyle = 'rgba(140, 88, 58, 0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardBoxX, cardBoxY, cardBoxW, cardBoxH, 28);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const textPadX = cardBoxX + 58;
  const maxTextW = cardBoxW - 116;

  // To line
  const toValue = payload.to.trim() || '親愛的朋友';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#C84B31';
  ctx.font = '700 34px "Zen Maru Gothic", "Noto Sans TC", sans-serif';
  ctx.fillText(`To：${toValue}`, textPadX, cardBoxY + 46);

  // Subtle hairline under To
  ctx.strokeStyle = 'rgba(140, 88, 58, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(textPadX, cardBoxY + 98);
  ctx.lineTo(textPadX + maxTextW, cardBoxY + 98);
  ctx.stroke();

  // Message body
  const msgValue = payload.message.trim() || DEFAULT_CHRISTMAS_MESSAGE;
  ctx.fillStyle = '#4A2E1E';
  ctx.font = '500 30px "Noto Sans TC", sans-serif';
  const wrappedLines = wrapChineseParagraphs(ctx, msgValue, maxTextW).slice(0, 6);
  wrappedLines.forEach((line, idx) => {
    ctx.fillText(line, textPadX, cardBoxY + 132 + idx * 50);
  });

  // From signature (bottom-right of letter box)
  const fromValue = payload.from.trim() || '你的聖誕烘焙小精靈';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#2D5A4C';
  ctx.font = '700 32px "Zen Maru Gothic", "Noto Sans TC", sans-serif';
  ctx.fillText(`From：${fromValue}`, textPadX + maxTextW, cardBoxY + cardBoxH - 74);

  // Footer studio mark
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C583A';
  ctx.font = '500 18px "Noto Sans TC", sans-serif';
  ctx.fillText('Christmas Cookie Studio · 手作聖誕紀念卡', width / 2, height - 92);

  return canvas;
}

export async function downloadChristmasCardPng(
  payload: ChristmasCardPayload,
): Promise<void> {
  const cardCanvas = renderChristmasCardCanvas(payload);
  const filename = `christmas-cookie-card-${Date.now()}.png`;

  await new Promise<void>((resolve) => {
    cardCanvas.toBlob((blob) => {
      const link = document.createElement('a');
      if (blob) {
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        link.href = cardCanvas.toDataURL('image/png');
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
      resolve();
    }, 'image/png');
  });
}
