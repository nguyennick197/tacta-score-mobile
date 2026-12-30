import { useState } from 'react';

import { BoardPhoto } from '@/components/BoardPhoto';
import { Panel, ToolRow, type Hint } from '@/components/Panel';
import { ScoreRow } from '@/components/ScoreRow';
import { ToolButton } from '@/components/ToolButton';
import type { Photo } from '@/lib/games/tacta';
import { TACTA_COLORS, scoreDots, type TactaColor } from '@/lib/vision/colors';
import { isUnsureDot, toggleDot, type Dot } from '@/lib/vision/detectDots';

/** Comfortable finger radius, in screen points. */
const TOUCH_RADIUS = 22;

interface Props {
  photo: Photo;
  /** The photo was taken at an angle. */
  steep: boolean;
  dots: readonly Dot[];
  /** The user has changed something, so advice about the photo is out of date. */
  edited: boolean;
  canUndo: boolean;
  onEdit: (change: (dots: readonly Dot[]) => readonly Dot[]) => void;
  onUndo: () => void;
}

/** Dots counted straight from the photo. */
export function PhotoTab({ photo, steep, dots, edited, canUndo, onEdit, onUndo }: Props) {
  const scores = scoreDots(dots);
  const [brush, setBrush] = useState<TactaColor>(() => {
    const best = Math.max(...Object.values(scores));
    return TACTA_COLORS.find((c) => scores[c] === best) ?? 'blue';
  });

  const onTap = (x: number, y: number, pixelsPerPoint: number) => {
    if (x < 0 || y < 0 || x >= photo.width || y >= photo.height) return;
    const r = photo.dotRadius;
    // Finger-sized target, but never so wide that it reaches the next dot.
    const reach = Math.max(r * 1.5, Math.min(TOUCH_RADIUS * pixelsPerPoint, r * 3));
    onEdit((current) => toggleDot(current, { x, y, r, color: brush, confidence: 1 }, reach));
  };

  return (
    <>
      <BoardPhoto photo={photo} dots={dots} onTap={onTap} />
      <Panel hint={hintFor(photo, dots, steep, edited)}>
        <ScoreRow scores={scores} selected={brush} onSelect={setBrush} />
        <ToolRow>
          <ToolButton title="Undo" disabled={!canUndo} onPress={onUndo} />
        </ToolRow>
      </Panel>
    </>
  );
}

/** The most important thing to say right now. */
function hintFor(photo: Photo, dots: readonly Dot[], steep: boolean, edited: boolean): Hint {
  if (dots.length === 0 && !edited)
    return { text: 'No dots found. Try a closer, sharper photo taken from above.', warn: true };
  if (photo.tooSmall)
    return {
      text: 'The dots are very small in this photo. Check the count, or retake it closer.',
      warn: true,
    };
  if (steep && !edited)
    return {
      text: 'Taken at a steep angle, so dots may be missed. For the best count, retake it from straight above.',
      warn: true,
    };
  const unsure = dots.filter(isUnsureDot).length;
  if (unsure > 0)
    return {
      text: `Check the ${unsure === 1 ? 'dot' : `${unsure} dots`} circled in yellow. Tap to remove.`,
      warn: true,
    };
  return {
    text: 'Tap a dot to remove it. Tap a missed dot to add it in the selected color.',
    warn: false,
  };
}
