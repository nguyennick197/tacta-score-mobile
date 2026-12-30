import { Canvas, Group, Image, Picture, RoundedRect, Skia, useImage } from '@shopify/react-native-skia';
import { useEffect, useImperativeHandle, useMemo, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { cardPicture } from '@/components/cardPicture';
import { useZoomPan, type Frame } from '@/components/useZoomPan';
import { CARD_CORNER, CARD_H, CARD_W, HALF_H, HALF_W } from '@/lib/board/cards';
import { covers, doubtfulCards, flattenMatrix, type Board, type PlacedCard } from '@/lib/board/layout';
import { stage } from '@/lib/theme';

/** Where the held card is, and the saved position it was picked up from. */
interface Drag {
  fromX: number;
  fromY: number;
  x: number;
  y: number;
}
const NO_DRAG: Drag = { fromX: NaN, fromY: NaN, x: 0, y: 0 };

const CARD_ZOOM = 3.5;

export interface BoardEditorHandle {
  /** Zooms in on a card. */
  showCard: (card: PlacedCard) => void;
}

interface Props {
  ref?: Ref<BoardEditorHandle>;
  board: Board;
  photo: { uri: string; width: number; height: number };
  /** Shows the photo through half-transparent cards, for checking. */
  showPhoto: boolean;
  selected: string | null;
  onSelect: (key: string | null) => void;
  onMove: (key: string, x: number, y: number) => void;
}

/** The rebuilt table. Tap a card to select it, then drag it to move it. */
export function BoardEditor({ ref, board, photo, showPhoto, selected, onSelect, onMove }: Props) {
  const image = useImage(photo.uri);
  const drag = useSharedValue<Drag>(NO_DRAG);
  const dragging = useSharedValue(false);
  useEffect(() => {
    drag.value = NO_DRAG;
  }, [board, drag]);

  // Fixed per photo: refitting during an edit would make the view jump.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const frame = useMemo(() => frameAround(board, photo), [photo.uri]);
  const { box, fit, zoom, tx, ty, panBy, showPoint, toContent, withTap, onLayout } = useZoomPan({
    frame,
    maxZoom: 8,
    doubleTapZoom: CARD_ZOOM,
    roam: true,
  });

  useImperativeHandle(ref, () => ({ showCard: (card) => showPoint(card.x, card.y, CARD_ZOOM) }));

  const active = board.cards.find((c) => c.key === selected);
  const grab = active && {
    x: active.x,
    y: active.y,
    cos: Math.cos(active.angle),
    sin: Math.sin(active.angle),
    // A little extra so small cards are easy to grab.
    hw: HALF_W * board.unit * 1.15,
    hh: HALF_H * board.unit * 1.15,
  };

  const pan = Gesture.Pan()
    .maxPointers(1)
    // At touch-down, not onStart: by then the finger has moved several points,
    // which is enough to have left a small card.
    .onBegin((e) => {
      dragging.value = false;
      if (!grab || !fit) return;
      const touch = toContent(e.x, e.y);
      const dx = touch.x - grab.x;
      const dy = touch.y - grab.y;
      dragging.value =
        Math.abs(grab.cos * dx + grab.sin * dy) <= grab.hw &&
        Math.abs(grab.cos * dy - grab.sin * dx) <= grab.hh;
    })
    .onStart(() => {
      if (dragging.value && grab) drag.value = { fromX: grab.x, fromY: grab.y, x: grab.x, y: grab.y };
    })
    .onChange((e) => {
      if (dragging.value) {
        const k = zoom.value * fit;
        const { fromX, fromY, x, y } = drag.value;
        drag.value = { fromX, fromY, x: x + e.changeX / k, y: y + e.changeY / k };
      } else {
        panBy(e.changeX, e.changeY);
      }
    })
    .onEnd(() => {
      if (dragging.value && selected) scheduleOnRN(onMove, selected, drag.value.x, drag.value.y);
    });

  const pick = (x: number, y: number) => {
    const hit = board.cards.findLast((c) => covers(c, board.unit, x, y));
    onSelect(hit && hit.key !== selected ? hit.key : null);
  };

  const view = useDerivedValue(() => [
    { translateX: box.width / 2 + tx.value },
    { translateY: box.height / 2 + ty.value },
    { scale: zoom.value * fit },
    { translateX: -frame.cx },
    { translateY: -frame.cy },
  ]);

  const photoMatrix = useMemo(
    () => Skia.Matrix(board.tilt && flattenMatrix(board.tilt)),
    [board.tilt],
  );
  const doubtful = new Set(doubtfulCards(board));
  return (
    <GestureDetector gesture={withTap(pan, pick)}>
      <View
        style={{ flex: 1, overflow: 'hidden', backgroundColor: stage.bg }}
        accessibilityLabel={`Rebuilt board with ${board.cards.length} cards`}
        onLayout={onLayout}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Group transform={view}>
            {showPhoto && image && (
              <Group matrix={photoMatrix}>
                <Image image={image} x={0} y={0} width={photo.width} height={photo.height} fit="fill" />
              </Group>
            )}
            {board.cards.map((c) => (
              <CardGroup
                key={c.key}
                card={c}
                unit={board.unit}
                faded={showPhoto}
                drag={drag}
                active={c.key === selected}
                doubtful={doubtful.has(c)}
              />
            ))}
          </Group>
        </Canvas>
      </View>
    </GestureDetector>
  );
}

/** Fits the cards themselves, which may reach past the photo's edge. */
function frameAround({ cards, unit }: Board, photo: { width: number; height: number }): Frame {
  const reach = 0.75 * CARD_H * unit;
  const x0 = Math.min(0, ...cards.map((c) => c.x - reach));
  const y0 = Math.min(0, ...cards.map((c) => c.y - reach));
  const x1 = Math.max(photo.width, ...cards.map((c) => c.x + reach));
  const y1 = Math.max(photo.height, ...cards.map((c) => c.y + reach));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, width: x1 - x0, height: y1 - y0 };
}

interface CardGroupProps {
  card: PlacedCard;
  unit: number;
  faded: boolean;
  drag: SharedValue<Drag>;
  active: boolean;
  /** Worth a second look by the user. */
  doubtful: boolean;
}

function CardGroup({ card, unit, faded, drag, active, doubtful }: CardGroupProps) {
  const mark = active ? stage.text : doubtful ? stage.warn : null;
  const { x, y, angle } = card;
  const transform = useDerivedValue(() => {
    const d = drag.value;
    // Once the drop is saved, x and y change and the drag no longer applies.
    const held = active && d.fromX === x && d.fromY === y;
    return [
      { translateX: held ? d.x : x },
      { translateY: held ? d.y : y },
      { rotate: angle },
      { scale: unit },
    ];
  });
  return (
    <Group transform={transform} opacity={faded ? 0.6 : 1}>
      <Picture picture={cardPicture(card.cardId, card.color, card.flipped)} />
      {mark && (
        <RoundedRect
          x={-HALF_W - 1}
          y={-HALF_H - 1}
          width={CARD_W + 2}
          height={CARD_H + 2}
          r={CARD_CORNER}
          color={mark}
          style="stroke"
          strokeWidth={4}
        />
      )}
    </Group>
  );
}
