import {
  createPicture,
  matchFont,
  PaintStyle,
  Skia,
  type SkCanvas,
  type SkPicture,
} from '@shopify/react-native-skia';
import { Platform } from 'react-native';

import { CARD_BY_ID, CARD_CORNER, CARD_H, CARD_W, DOT_R, type Point } from '@/lib/board/cards';
import { CARD } from '@/lib/theme';
import type { TactaColor } from '@/lib/vision/colors';

const cache = new Map<string, SkPicture>();
const font = matchFont({
  fontFamily: Platform.select({ ios: 'Helvetica Neue', default: 'sans-serif' }),
  fontSize: 24,
  fontWeight: 'bold',
});

/**
 * A plain diagram of the card in card units, centred on the origin. It shows
 * what is needed to check a score, and deliberately not the printed artwork.
 */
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
  const white = paint('#FFFFFF');
  const shade = paint('#00000047');
  const hollow = stroke('#00000059', 1.2);
  const edge = stroke('#0B0B10', 1.5);

  const outline = Skia.RRectXY(
    Skia.XYWHRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H),
    CARD_CORNER,
    CARD_CORNER,
  );
  const trace = (points: readonly Point[], close: boolean) => {
    const path = Skia.Path.Make();
    points.forEach(([x, y], i) => (i ? path.lineTo(m * x, y) : path.moveTo(m * x, y)));
    if (close) path.close();
    return path;
  };

  canvas.drawRRect(outline, paint(color ? CARD[color].fill : '#5A5A6B'));
  canvas.save();
  canvas.clipRRect(outline, 1, true);
  for (const s of card.shapes) {
    if (s.filled) canvas.drawPath(trace(s.polygon, true), shade);
    else canvas.drawPath(trace(s.line, false), hollow);
  }
  canvas.restore();
  for (const s of card.shapes) for (const [x, y] of s.dots) canvas.drawCircle(m * x, y, DOT_R, white);
  canvas.drawRRect(outline, edge);

  const text = color ? String(card.value) : 'Start';
  font.setSize(color ? 24 : 16);
  const { width } = font.measureText(text);
  canvas.drawText(text, -width / 2, font.getSize() * 0.36, white, font);
}

function paint(color: string) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  return p;
}

function stroke(color: string, width: number) {
  const p = paint(color);
  p.setStyle(PaintStyle.Stroke);
  p.setStrokeWidth(width);
  return p;
}
