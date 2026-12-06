/* Square crop for the profile photo — the maths behind AvatarCropper.

   The photo sits in a square view. At zoom 1 it just covers the view (like
   object-fit: cover); zoom goes up to MAX_ZOOM. (x, y) is how far the photo's
   centre is moved from the view's centre, in view pixels, and is always kept
   small enough that the photo still covers the whole view, so the saved
   picture never has an empty edge. Whatever the view shows is what gets
   saved: the avatar is the circle inscribed in it. */

export interface CropState {
  zoom: number;
  x: number;
  y: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** Saved size. Avatars are drawn at up to 112px, so 512 leaves room for sharp
    screens without a heavy upload. */
export const AVATAR_OUTPUT_SIZE = 512;

export const CENTERED: CropState = { zoom: 1, x: 0, y: 0 };

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Scale at which the image just covers a `view`-sized square. */
export const coverScale = (width: number, height: number, view: number): number =>
  Math.max(view / width, view / height);

/** Keeps the zoom in range and the photo covering the view. */
export const clampCrop = (
  crop: CropState,
  width: number,
  height: number,
  view: number,
): CropState => {
  const zoom = clamp(crop.zoom, MIN_ZOOM, MAX_ZOOM);
  const scale = coverScale(width, height, view) * zoom;
  const maxX = Math.max(0, (width * scale - view) / 2);
  const maxY = Math.max(0, (height * scale - view) / 2);
  /* `+ 0` turns -0 into 0, so a centred crop compares equal to CENTERED. */
  return { zoom, x: clamp(crop.x, -maxX, maxX) + 0, y: clamp(crop.y, -maxY, maxY) + 0 };
};

/** Zooms around the centre of the view: the point in the middle stays put. */
export const zoomCrop = (
  crop: CropState,
  nextZoom: number,
  width: number,
  height: number,
  view: number,
): CropState => {
  const zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  const k = zoom / crop.zoom;
  return clampCrop({ zoom, x: crop.x * k, y: crop.y * k }, width, height, view);
};

/** Where the image is drawn inside the view, in view pixels. */
export const imageBox = (crop: CropState, width: number, height: number, view: number) => {
  const scale = coverScale(width, height, view) * crop.zoom;
  const w = width * scale;
  const h = height * scale;
  return {
    left: view / 2 - w / 2 + crop.x,
    top: view / 2 - h / 2 + crop.y,
    width: w,
    height: h,
    scale,
  };
};

/** The square of the image, in its own pixels, that the view shows. */
export const sourceSquare = (crop: CropState, width: number, height: number, view: number) => {
  const box = imageBox(crop, width, height, view);
  return { sx: -box.left / box.scale, sy: -box.top / box.scale, size: view / box.scale };
};

/** Draws that square into a JPEG of AVATAR_OUTPUT_SIZE. Throws if the browser
    cannot make one. */
export const cropToBlob = async (
  image: CanvasImageSource,
  square: { sx: number; sy: number; size: number },
  output = AVATAR_OUTPUT_SIZE,
): Promise<Blob> => {
  const canvas = document.createElement('canvas');
  canvas.width = output;
  canvas.height = output;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  /* A transparent PNG would turn black in a JPEG. */
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, output, output);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, square.sx, square.sy, square.size, square.size, 0, 0, output, output);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9),
  );
  if (!blob) throw new Error('Could not encode the photo');
  return blob;
};
