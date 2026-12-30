import { Canvas, Group, Image, Picture, RoundedRect, Skia, useImage } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { cardPicture } from '@/components/cardPicture';
import { CARD_CORNER, CARD_H, CARD_W } from '@/lib/board/cards';
import { covers, duplicateKeys, flattenMatrix, type Board } from '@/lib/board/layout';
import { theme } from '@/lib/theme';

const MAX_ZOOM = 8;

/** Where the held card is, and the saved position it was picked up from. */
interface Drag {
  fromX: number;
  fromY: number;
  x: number;
  y: number;
}
const NO_DRAG: Drag = { fromX: NaN, fromY: NaN, x: 0, y: 0 };

interface Props {
  board: Board;
  photo: { uri: string; width: number; height: number };
  /** Shows the photo through half-transparent cards, for checking. */
  showPhoto: boolean;
  selected: string | null;
  onSelect: (key: string | null) => void;
  onMove: (key: string, x: number, y: number) => void;
}

/** The rebuilt table. Tap a card to select it, then drag it to move it. */
export function BoardEditor({ board, photo, showPhoto, selected, onSelect, onMove }: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const image = useImage(photo.uri);
  const zoom = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const start = useSharedValue({ zoom: 1, tx: 0, ty: 0, fx: 0, fy: 0 });
  const drag = useSharedValue<Drag>(NO_DRAG);
  const dragging = useSharedValue(false);
  useEffect(() => {
    drag.value = NO_DRAG;
  }, [board, drag]);

  // Fit the cards themselves, which may reach past the photo's edge.
  const frame = useMemo(() => {
    const reach = 0.75 * CARD_H * board.unit;
    const xs = board.cards.map((c) => c.x);
    const ys = board.cards.map((c) => c.y);
    const x0 = Math.min(0, ...xs.map((x) => x - reach));
    const y0 = Math.min(0, ...ys.map((y) => y - reach));
    const x1 = Math.max(photo.width, ...xs.map((x) => x + reach));
    const y1 = Math.max(photo.height, ...ys.map((y) => y + reach));
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
    // Fixed per photo: refitting during an edit would make the view jump.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo.uri]);
  const fit = box.width ? Math.min(box.width / frame.w, box.height / frame.h) : 0;

  const active = board.cards.find((c) => c.key === selected);
  const grab = active && {
    x: active.x,
    y: active.y,
    cos: Math.cos(active.angle),
    sin: Math.sin(active.angle),
    // A little extra so small cards are easy to grab.
    hw: (CARD_W / 2) * board.unit * 1.15,
    hh: (CARD_H / 2) * board.unit * 1.15,
  };

  const clampPan = () => {
    'worklet';
    const mx = (frame.w * fit * zoom.value) / 2;
    const my = (frame.h * fit * zoom.value) / 2;
    tx.value = Math.min(mx, Math.max(-mx, tx.value));
    ty.value = Math.min(my, Math.max(-my, ty.value));
  };

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      start.value = {
        zoom: zoom.value,
        tx: tx.value,
        ty: ty.value,
        fx: e.focalX - box.width / 2,
        fy: e.focalY - box.height / 2,
      };
    })
    .onUpdate((e) => {
      const s = start.value;
      zoom.value = Math.min(MAX_ZOOM, Math.max(1, s.zoom * e.scale));
      const k = zoom.value / s.zoom;
      tx.value = s.fx - (s.fx - s.tx) * k;
      ty.value = s.fy - (s.fy - s.ty) * k;
      clampPan();
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart((e) => {
      dragging.value = false;
      if (!grab || !fit) return;
      const k = zoom.value * fit;
      const dx = (e.x - e.translationX - box.width / 2 - tx.value) / k + frame.cx - grab.x;
      const dy = (e.y - e.translationY - box.height / 2 - ty.value) / k + frame.cy - grab.y;
      dragging.value =
        Math.abs(grab.cos * dx + grab.sin * dy) <= grab.hw &&
        Math.abs(grab.cos * dy - grab.sin * dx) <= grab.hh;
      if (dragging.value) drag.value = { fromX: grab.x, fromY: grab.y, x: grab.x, y: grab.y };
    })
    .onChange((e) => {
      if (dragging.value) {
        const k = zoom.value * fit;
        const { fromX, fromY, x, y } = drag.value;
        drag.value = { fromX, fromY, x: x + e.changeX / k, y: y + e.changeY / k };
      } else {
        tx.value += e.changeX;
        ty.value += e.changeY;
        clampPan();
      }
    })
    .onEnd(() => {
      if (dragging.value && selected) scheduleOnRN(onMove, selected, drag.value.x, drag.value.y);
    });

  const pick = (x: number, y: number) => {
    const hit = board.cards.findLast((c) => covers(c, board.unit, x, y));
    onSelect(hit && hit.key !== selected ? hit.key : null);
  };
  const toBoardPoint = (x: number, y: number) => {
    'worklet';
    const k = zoom.value * fit;
    return [
      (x - box.width / 2 - tx.value) / k + frame.cx,
      (y - box.height / 2 - ty.value) / k + frame.cy,
    ] as const;
  };
  const tap = Gesture.Tap().onEnd((e) => {
    if (!fit) return;
    const [x, y] = toBoardPoint(e.x, e.y);
    scheduleOnRN(pick, x, y);
  });
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      const next = zoom.value > 1.5 ? 1 : 3.5;
      const k = next / zoom.value;
      const fx = e.x - box.width / 2;
      const fy = e.y - box.height / 2;
      tx.value = withTiming(next === 1 ? 0 : fx - (fx - tx.value) * k);
      ty.value = withTiming(next === 1 ? 0 : fy - (fy - ty.value) * k);
      zoom.value = withTiming(next);
    });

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
  const duplicates = duplicateKeys(board);
  return (
    <GestureDetector
      gesture={Gesture.Race(Gesture.Simultaneous(pinch, pan), Gesture.Exclusive(doubleTap, tap))}>
      <View
        style={{ flex: 1, overflow: 'hidden' }}
        accessibilityLabel={`Rebuilt board with ${board.cards.length} cards`}
        onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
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
                mark={
                  c.key === selected
                    ? theme.text
                    : c.unsure || duplicates.has(c.key)
                      ? theme.warn
                      : null
                }
              />
            ))}
          </Group>
        </Canvas>
      </View>
    </GestureDetector>
  );
}

interface CardGroupProps {
  card: Board['cards'][number];
  unit: number;
  faded: boolean;
  drag: SharedValue<Drag>;
  active: boolean;
  mark: string | null;
}

function CardGroup({ card, unit, faded, drag, active, mark }: CardGroupProps) {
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
          x={-CARD_W / 2 - 1}
          y={-CARD_H / 2 - 1}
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
