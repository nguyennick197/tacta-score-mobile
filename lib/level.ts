/** How far a phone is from lying flat, in degrees along its two sides. */
export interface Tilt {
  /** Positive when the right side is lower. */
  right: number;
  /** Positive when the top is lower. */
  top: number;
}

/** Within this many degrees a photo is as good as one from straight above. */
export const LEVEL_WITHIN = 5;

const degrees = (radians: number) => (radians * 180) / Math.PI;

/**
 * Tilt from an accelerometer at rest. iOS and Android report gravity with
 * opposite signs; dividing by z makes them agree.
 */
export function tiltOf({ x, y, z }: { x: number; y: number; z: number }): Tilt {
  const down = Math.abs(z) < 1e-6 ? 1e-6 : -z;
  return { right: degrees(Math.atan(x / down)), top: degrees(Math.atan(y / down)) };
}

export const steepness = ({ right, top }: Tilt): number => Math.hypot(right, top);

export const isLevel = (tilt: Tilt): boolean => steepness(tilt) <= LEVEL_WITHIN;

/** Follows the sensor without its jitter. */
export const smooth = (from: Tilt | null, to: Tilt, share = 0.3): Tilt =>
  from
    ? { right: from.right + (to.right - from.right) * share, top: from.top + (to.top - from.top) * share }
    : to;
