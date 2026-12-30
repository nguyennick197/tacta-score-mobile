import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { recognizeInSteps, toBoardLayout } from './board/recognize.ts';
import type { Board } from './board/layout.ts';
import { detectDots, type Dot, type RgbaImage } from './vision/detectDots.ts';

/** Large enough for dots on a crowded table, small enough to stay quick. */
const MAX_EDGE = 2400;
/** Below this radius, digits and dots start to look alike. */
const MIN_RELIABLE_RADIUS = 2.6;

export interface Analysis {
  /** Upright, resized copy of the photo. Dot coordinates refer to this image. */
  uri: string;
  width: number;
  height: number;
  dots: Dot[];
  pixels: RgbaImage;
  dotRadius: number;
  tooSmall: boolean;
}

/** Runs entirely on the device; the photo is never uploaded. */
export async function analyzePhoto(sourceUri: string): Promise<Analysis> {
  // Rendering applies the EXIF rotation, which raw decoding would ignore.
  let image = await ImageManipulator.manipulate(sourceUri).renderAsync();
  if (Math.max(image.width, image.height) > MAX_EDGE) {
    const size = image.width >= image.height ? { width: MAX_EDGE } : { height: MAX_EDGE };
    image = await ImageManipulator.manipulate(image).resize(size).renderAsync();
  }
  const saved = await image.saveAsync({ compress: 0.95, format: SaveFormat.JPEG });

  const decoded = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(saved.uri));
  if (!decoded) throw new Error('This photo could not be decoded.');
  const width = decoded.width();
  const height = decoded.height();
  const data = decoded.readPixels(0, 0, {
    width,
    height,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });
  decoded.dispose();
  if (!(data instanceof Uint8Array)) throw new Error('This photo could not be read.');

  const started = Date.now();
  const pixels = { width, height, data };
  const dots = detectDots(pixels);
  if (__DEV__) console.log(`detectDots ${width}x${height}: ${dots.length} dots, ${Date.now() - started} ms`);

  const radii = dots.map((d) => d.r).sort((a, b) => a - b);
  const dotRadius = radii[radii.length >> 1] ?? Math.max(width, height) / 250;
  return {
    uri: saved.uri,
    width,
    height,
    dots,
    pixels,
    dotRadius,
    tooSmall: dots.length > 0 && dotRadius < MIN_RELIABLE_RADIUS,
  };
}

/** Rebuilds the card layout, handing control back to the UI as it goes. */
export async function rebuildBoard(
  { pixels, dots }: Analysis,
  onProgress: (share: number) => void,
  isCancelled: () => boolean,
): Promise<Board | null> {
  const started = Date.now();
  const steps = recognizeInSteps(pixels, dots);
  let pause = started;
  for (;;) {
    const { done, value } = steps.next();
    if (done) {
      if (__DEV__) console.log(`recognizeCards: ${value.length} cards, ${Date.now() - started} ms`);
      return toBoardLayout(value);
    }
    if (Date.now() - pause > 60) {
      onProgress(value);
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (isCancelled()) return null;
      pause = Date.now();
    }
  }
}
