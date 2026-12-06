import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AVATAR_OUTPUT_SIZE,
  CENTERED,
  clampCrop,
  coverScale,
  cropToBlob,
  imageBox,
  MAX_ZOOM,
  sourceSquare,
  zoomCrop,
} from './avatarCrop';

const VIEW = 256;
/* A landscape photo: at zoom 1 it is 512 × 256 in the view, so it can slide
   128px left or right and not at all up or down. */
const W = 1000;
const H = 500;

describe('coverScale', () => {
  it('scales the shorter side to the view, like object-fit: cover', () => {
    expect(coverScale(W, H, VIEW)).toBeCloseTo(0.512);
    expect(coverScale(H, W, VIEW)).toBeCloseTo(0.512);
  });
});

describe('clampCrop', () => {
  it('never lets an edge of the photo show inside the view', () => {
    expect(clampCrop({ zoom: 1, x: 500, y: 50 }, W, H, VIEW)).toEqual({ zoom: 1, x: 128, y: 0 });
    expect(clampCrop({ zoom: 1, x: -500, y: -50 }, W, H, VIEW)).toEqual({ zoom: 1, x: -128, y: 0 });
  });

  it('keeps the zoom between 1 and the maximum', () => {
    expect(clampCrop({ zoom: 10, x: 0, y: 0 }, W, H, VIEW).zoom).toBe(MAX_ZOOM);
    expect(clampCrop({ zoom: 0.2, x: 0, y: 0 }, W, H, VIEW).zoom).toBe(1);
  });

  it('gives a centred crop that equals CENTERED', () => {
    expect(clampCrop({ zoom: 1, x: -0, y: -0 }, W, H, VIEW)).toEqual(CENTERED);
  });
});

describe('zoomCrop', () => {
  it('zooms around the middle of the view', () => {
    /* The point under the centre stays there: the offset grows with the zoom. */
    expect(zoomCrop({ zoom: 1, x: 100, y: 0 }, 2, W, H, VIEW)).toEqual({ zoom: 2, x: 200, y: 0 });
  });

  it('pulls the photo back in when zooming out would uncover an edge', () => {
    expect(zoomCrop({ zoom: 4, x: 896, y: 300 }, 1, W, H, VIEW)).toEqual({ zoom: 1, x: 128, y: 0 });
  });
});

describe('sourceSquare', () => {
  it('takes the middle square of the photo when nothing was moved', () => {
    const square = sourceSquare(CENTERED, W, H, VIEW);
    expect(square.sx).toBeCloseTo(250);
    expect(square.sy).toBeCloseTo(0);
    expect(square.size).toBeCloseTo(500);
  });

  it('takes the left edge once the photo is pushed all the way right', () => {
    expect(sourceSquare({ zoom: 1, x: 128, y: 0 }, W, H, VIEW).sx).toBeCloseTo(0);
  });

  it('takes a smaller square, still centred, when zoomed in', () => {
    const square = sourceSquare({ zoom: 2, x: 0, y: 0 }, W, H, VIEW);
    expect(square.sx).toBeCloseTo(375);
    expect(square.sy).toBeCloseTo(125);
    expect(square.size).toBeCloseTo(250);
  });

  it('always stays inside the photo, whatever the crop', () => {
    for (const [w, h] of [
      [W, H],
      [H, W],
      [300, 300],
      [4032, 3024],
    ]) {
      for (const zoom of [1, 1.7, 2.5, 4]) {
        for (const [x, y] of [
          [9999, 9999],
          [-9999, 9999],
          [37, -51],
          [0, 0],
        ]) {
          const crop = clampCrop({ zoom, x, y }, w, h, VIEW);
          const s = sourceSquare(crop, w, h, VIEW);
          expect(s.sx).toBeGreaterThanOrEqual(-1e-6);
          expect(s.sy).toBeGreaterThanOrEqual(-1e-6);
          expect(s.sx + s.size).toBeLessThanOrEqual(w + 1e-6);
          expect(s.sy + s.size).toBeLessThanOrEqual(h + 1e-6);
        }
      }
    }
  });

  it('matches where the photo is drawn in the view', () => {
    const crop = { zoom: 1.5, x: 40, y: -20 };
    const box = imageBox(crop, W, H, VIEW);
    const square = sourceSquare(crop, W, H, VIEW);
    /* The view's top-left corner, mapped back into the photo. */
    expect((0 - box.left) / box.scale).toBeCloseTo(square.sx);
    expect((0 - box.top) / box.scale).toBeCloseTo(square.sy);
  });
});

describe('cropToBlob', () => {
  afterEach(() => vi.restoreAllMocks());

  it('draws the chosen square into a square JPEG', async () => {
    const drawImage = vi.fn();
    const ctx = { fillRect: vi.fn(), drawImage, fillStyle: '', imageSmoothingQuality: '' };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    );
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((done: BlobCallback, type?: string) =>
        done(new Blob(['jpeg'], { type })),
      );

    const image = {} as CanvasImageSource;
    const blob = await cropToBlob(image, { sx: 10, sy: 20, size: 300 });

    expect(blob.type).toBe('image/jpeg');
    expect(drawImage).toHaveBeenCalledWith(
      image,
      10,
      20,
      300,
      300,
      0,
      0,
      AVATAR_OUTPUT_SIZE,
      AVATAR_OUTPUT_SIZE,
    );
    const canvas = toBlob.mock.contexts[0] as HTMLCanvasElement;
    expect(canvas.width).toBe(AVATAR_OUTPUT_SIZE);
    expect(canvas.height).toBe(AVATAR_OUTPUT_SIZE);
  });

  it('fails loudly when the browser cannot encode the picture', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done: BlobCallback) =>
      done(null),
    );
    await expect(cropToBlob({} as CanvasImageSource, { sx: 0, sy: 0, size: 1 })).rejects.toThrow();
  });
});
