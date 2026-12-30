import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture, type PanGesture } from 'react-native-gesture-handler';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** The part of the content's own coordinates that fills the view at zoom 1. */
export interface Frame {
  cx: number;
  cy: number;
  width: number;
  height: number;
}

interface Options {
  frame: Frame;
  maxZoom: number;
  doubleTapZoom: number;
  /** Lets the content be dragged until its edge reaches the middle of the view. */
  roam?: boolean;
}

/**
 * Pinch to zoom, drag to pan, double tap to zoom in and out. Used by both the
 * photo and the rebuilt board, which draw with `tx`, `ty` and `zoom`.
 */
export function useZoomPan({ frame, maxZoom, doubleTapZoom, roam = false }: Options) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const zoom = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const start = useSharedValue({ zoom: 1, tx: 0, ty: 0, fx: 0, fy: 0 });

  /** Screen points per content unit at zoom 1; 0 until the view is laid out. */
  const fit = box.width ? Math.min(box.width / frame.width, box.height / frame.height) : 0;

  const clampTo = (value: number, content: number, view: number, scale: number) => {
    'worklet';
    const limit = Math.max(0, (content * fit * scale - (roam ? 0 : view)) / 2);
    return Math.min(limit, Math.max(-limit, value));
  };
  const panTo = (x: number, y: number) => {
    'worklet';
    tx.value = clampTo(x, frame.width, box.width, zoom.value);
    ty.value = clampTo(y, frame.height, box.height, zoom.value);
  };
  const panBy = (dx: number, dy: number) => {
    'worklet';
    panTo(tx.value + dx, ty.value + dy);
  };
  /** Position in the view to position in the content. */
  const toContent = (x: number, y: number) => {
    'worklet';
    const k = zoom.value * fit;
    return {
      x: (x - box.width / 2 - tx.value) / k + frame.cx,
      y: (y - box.height / 2 - ty.value) / k + frame.cy,
    };
  };

  /** Moves a point of the content to the middle of the view. */
  const showPoint = (x: number, y: number, scale: number) => {
    tx.value = withTiming(clampTo((frame.cx - x) * fit * scale, frame.width, box.width, scale));
    ty.value = withTiming(clampTo((frame.cy - y) * fit * scale, frame.height, box.height, scale));
    zoom.value = withTiming(scale);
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
      zoom.value = Math.min(maxZoom, Math.max(1, s.zoom * e.scale));
      // Keep the point under the fingers still.
      const k = zoom.value / s.zoom;
      panTo(s.fx - (s.fx - s.tx) * k, s.fy - (s.fy - s.ty) * k);
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      const next = zoom.value > 1.5 ? 1 : doubleTapZoom;
      const k = next / zoom.value;
      const fx = e.x - box.width / 2;
      const fy = e.y - box.height / 2;
      const x = next === 1 ? 0 : clampTo(fx - (fx - tx.value) * k, frame.width, box.width, next);
      const y = next === 1 ? 0 : clampTo(fy - (fy - ty.value) * k, frame.height, box.height, next);
      tx.value = withTiming(x);
      ty.value = withTiming(y);
      zoom.value = withTiming(next);
    });

  /**
   * All gestures together. `onTap` gets the position in the content and how many
   * content units one screen point covers.
   */
  const withTap = (pan: PanGesture, onTap: (x: number, y: number, unitsPerPoint: number) => void) => {
    const tap = Gesture.Tap().onEnd((e) => {
      if (!fit) return;
      const { x, y } = toContent(e.x, e.y);
      scheduleOnRN(onTap, x, y, 1 / (zoom.value * fit));
    });
    return Gesture.Race(Gesture.Simultaneous(pinch, pan), Gesture.Exclusive(doubleTap, tap));
  };

  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setBox({ width: layout.width, height: layout.height });

  return { box, fit, zoom, tx, ty, panBy, showPoint, toContent, withTap, onLayout };
}
