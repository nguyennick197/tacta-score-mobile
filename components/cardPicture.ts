import {
  createPicture,
  matchFont,
  PaintStyle,
  Skia,
  type SkCanvas,
  type SkPicture,
} from '@shopify/react-native-skia';
import { Platform } from 'react-native';

import {
  CARD_BY_ID,
  CARD_CORNER,
  CARD_H,
  CARD_W,
  DOT_R,
  OUTLINE,
  type Point,
} from '@/lib/board/cards';
import { CARD } from '@/lib/theme';
import type { TactaColor } from '@/lib/vision/colors';

const cache = new Map<string, SkPicture>();
const font = matchFont({
  fontFamily: Platform.select({ ios: 'Helvetica Neue', default: 'sans-serif' }),
  fontSize: 14,
  fontWeight: 'bold',
});

/** The card's artwork in card units, centred on the origin. */
export function cardPicture(cardId: string, color: TactaColor | null, flipped: boolean): SkPicture {
  const key = `${cardId}/${color}/${flipped}`;
  let picture = cache.get(key);
  if (!picture) {
    picture = createPicture((canvas) => draw(canvas, cardId, color, flipped));
    cache.set(key, picture);
  }
  return picture;
}

function draw(canvas: SkCanvas, cardId: string, color: TactaColor | null, flipped: boolean) {
  const card = CARD_BY_ID[cardId];
  const m = flipped ? -1 : 1;
  const ink = paint(color ? CARD[color].fill : '#26262E');
  const black = paint('#0B0B10');
  const white = paint('#FFFFFF');
  const line = paint('#FFFFFF');
  line.setStyle(PaintStyle.Stroke);
  line.setStrokeWidth(1.8);

  const box = (inset: number, radius: number) =>
    Skia.RRectXY(
      Skia.XYWHRect(inset - CARD_W / 2, inset - CARD_H / 2, CARD_W - 2 * inset, CARD_H - 2 * inset),
      radius,
      radius,
    );
  const trace = (points: readonly Point[], close: boolean) => {
    const path = Skia.Path.Make();
    points.forEach(([x, y], i) => (i ? path.lineTo(m * x, y) : path.moveTo(m * x, y)));
    if (close) path.close();
    return path;
  };

  canvas.drawRRect(box(0, CARD_CORNER), ink);
  canvas.drawRRect(box(OUTLINE, 2), black);
  canvas.save();
  canvas.clipRRect(box(OUTLINE, 2), 1, true);
  for (const s of card.shapes) if (s.filled) canvas.drawPath(trace(s.polygon, true), ink);
  canvas.restore();
  for (const s of card.shapes) {
    canvas.drawPath(trace(s.line, false), line);
    for (const [x, y] of s.dots) canvas.drawCircle(m * x, y, DOT_R, white);
  }
  canvas.drawRRect(box(OUTLINE, 2), line);

  const badge = Skia.Path.Make();
  if (card.suit === 'circle') badge.addCircle(0, 0, 9.5);
  else if (card.suit === 'square') badge.addRRect(Skia.RRectXY(Skia.XYWHRect(-9, -9, 18, 18), 2.5, 2.5));
  else {
    badge.moveTo(0, -10.5);
    badge.lineTo(10.5, 8);
    badge.lineTo(-10.5, 8);
    badge.close();
  }
  canvas.drawPath(badge, color ? ink : black);
  canvas.drawPath(badge, line);
  const text = color ? String(card.value) : 'X';
  const size = card.suit === 'triangle' ? 11 : 14;
  font.setSize(size);
  const width = font.measureText(text).width;
  canvas.drawText(text, -width / 2 - (text === '1' ? 0.6 : 0), size * 0.36 + (card.suit === 'triangle' ? 1.6 : 0), white, font);
}

function paint(color: string) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  return p;
}
