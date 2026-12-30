import { AlphaType, ColorType, ImageFormat, Skia, type SkImage } from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { Board } from './board/layout.ts';
import type { Photo } from './games/tacta.ts';
import { median } from './math.ts';
import { detectDots, type Dot, type RgbaImage } from './vision/detectDots.ts';

/** Large enough for dots on a crowded table, small enough to stay quick. */
const MAX_EDGE = 2400;
/** Below this radius, digits and dots start to look alike. */
const MIN_RELIABLE_RADIUS = 2.6;
/** Longest stretch of work before the UI gets a turn. */
const MAX_BLOCK_MS = 60;

/** Saves an upright copy of the photo, no larger than needed. */
async function normalizePhoto(sourceUri: string): Promise<string> {
  // Rendering applies the EXIF rotation, which raw decoding would ignore.
  let image = await ImageManipulator.manipulate(sourceUri).renderAsync();
  if (Math.max(image.width, image.height) > MAX_EDGE) {
    const size = image.width >= image.height ? { width: MAX_EDGE } : { height: MAX_EDGE };
    image = await ImageManipulator.manipulate(image).resize(size).renderAsync();
  }
  return (await image.saveAsync({ compress: 0.95, format: SaveFormat.JPEG })).uri;
}

/** Decodes a photo for as long as `use` needs it. */
async function withImage<T>(uri: string, use: (image: SkImage) => T): Promise<T> {
  const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (!image) throw new Error('This photo could not be decoded.');
  try {
    return use(image);
  } finally {
    image.dispose();
  }
}

function readPixels(image: SkImage): RgbaImage {
  const width = image.width();
  const height = image.height();
  const data = image.readPixels(0, 0, {
    width,
    height,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });
  if (!(data instanceof Uint8Array)) throw new Error('This photo could not be read.');
  return { width, height, data };
}

/** Counts the dots. Runs entirely on the device; the photo is never uploaded. */
export async function analyzePhoto(sourceUri: string): Promise<{ photo: Photo; dots: Dot[] }> {
  const uri = await normalizePhoto(sourceUri);
  const pixels = await withImage(uri, readPixels);
  const { width, height } = pixels;
  const started = Date.now();
  const dots = detectDots(pixels);
  if (__DEV__) console.log(`detectDots ${width}x${height}: ${dots.length} dots, ${Date.now() - started} ms`);

  const dotRadius = median(dots.map((d) => d.r), Math.max(width, height) / 250);
  const tooSmall = dots.length > 0 && dotRadius < MIN_RELIABLE_RADIUS;
  return { photo: { uri, width, height, dotRadius, tooSmall }, dots };
}

/** Rebuilds the card layout, handing control back to the UI as it goes. */
export async function rebuildBoard(
  uri: string,
  dots: readonly Dot[],
  onProgress: (share: number) => void,
  isCancelled: () => boolean,
): Promise<Board | null> {
  // Loaded only now, because preparing its card tables would delay app start.
  const { recognizeInSteps, toBoardLayout } = await import('./recognize/recognize.ts');
  const pixels = await withImage(uri, readPixels);
  const started = Date.now();
  const steps = recognizeInSteps(pixels, dots);
  let pause = started;
  for (;;) {
    const { done, value } = steps.next();
    if (done) {
      if (__DEV__) console.log(`recognizeCards: ${value.length} cards, ${Date.now() - started} ms`);
      return toBoardLayout(value);
    }
    if (Date.now() - pause > MAX_BLOCK_MS) {
      onProgress(value);
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (isCancelled()) return null;
      pause = Date.now();
    }
  }
}

export const photoAsPngBase64 = (uri: string): Promise<string> =>
  withImage(uri, (image) => image.encodeToBase64(ImageFormat.PNG, 100));
