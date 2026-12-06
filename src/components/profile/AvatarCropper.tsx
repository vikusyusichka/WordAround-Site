/* "Adjust your photo" — the step between picking a picture and saving it.

   The learner sees the picture in a square with the avatar circle drawn on
   it, moves it by dragging (mouse, finger or arrow keys) and zooms with the
   slider, a pinch, the mouse wheel or + / −. What the circle shows is exactly
   what gets saved. Before this, the picked file went up as it was and the
   avatar showed whatever middle part object-fit happened to cut (QA). */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MagnifyingGlassMinus, MagnifyingGlassPlus } from '@phosphor-icons/react';

import {
  CENTERED,
  clampCrop,
  cropToBlob,
  imageBox,
  MAX_ZOOM,
  MIN_ZOOM,
  sourceSquare,
  zoomCrop,
  type CropState,
} from '@/lib/avatarCrop';

interface AvatarCropperProps {
  /** Object URL of the picked picture. */
  src: string;
  /** Where the last crop of this picture was left, to carry on from there. */
  initialCrop?: CropState;
  onCancel: () => void;
  onDone: (blob: Blob, crop: CropState) => void;
}

/** Side of the square view, in CSS pixels. Fits a 320px-wide phone. */
export const CROP_VIEW = 256;
const KEY_STEP = 8;
const ZOOM_STEP = 0.1;

export const AvatarCropper = ({ src, initialCrop, onCancel, onDone }: AvatarCropperProps) => {
  const { t } = useTranslation();
  const hintId = useId();
  const viewRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [crop, setCrop] = useState<CropState>(initialCrop ?? CENTERED);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  /* Fingers on the view, for dragging and pinching. */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);

  const move = useCallback(
    (dx: number, dy: number) => {
      if (!natural) return;
      setCrop((c) =>
        clampCrop({ ...c, x: c.x + dx, y: c.y + dy }, natural.w, natural.h, CROP_VIEW),
      );
    },
    [natural],
  );

  const zoomTo = useCallback(
    (next: (current: number) => number) => {
      if (!natural) return;
      setCrop((c) => zoomCrop(c, next(c.zoom), natural.w, natural.h, CROP_VIEW));
    },
    [natural],
  );

  /* The button that opened the picker is gone by now: focus the picture, so
     the arrow keys work straight away and the hint is read out. */
  useEffect(() => viewRef.current?.focus(), []);

  /* The wheel needs a non-passive listener to keep the page from scrolling. */
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomTo((z) => z * Math.exp(-event.deltaY * 0.002));
    };
    view.addEventListener('wheel', onWheel, { passive: false });
    return () => view.removeEventListener('wheel', onWheel);
  }, [zoomTo]);

  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) pinch.current = { distance: distance(), zoom: crop.zoom };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) {
      move(event.clientX - previous.x, event.clientY - previous.y);
    } else if (pointers.current.size === 2 && pinch.current) {
      const start = pinch.current;
      const now = distance();
      if (start.distance > 0) zoomTo(() => (start.zoom * now) / start.distance);
    }
  };

  const onPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? KEY_STEP * 4 : KEY_STEP;
    const actions: Record<string, () => void> = {
      /* The photo moves the way the arrow points, as it does when dragged. */
      ArrowLeft: () => move(-step, 0),
      ArrowRight: () => move(step, 0),
      ArrowUp: () => move(0, -step),
      ArrowDown: () => move(0, step),
      '+': () => zoomTo((z) => z + ZOOM_STEP),
      '=': () => zoomTo((z) => z + ZOOM_STEP),
      '-': () => zoomTo((z) => z - ZOOM_STEP),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const handleUse = async () => {
    const image = imageRef.current;
    if (!image || !natural || busy) return;
    setBusy(true);
    try {
      const blob = await cropToBlob(image, sourceSquare(crop, natural.w, natural.h, CROP_VIEW));
      onDone(blob, crop);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const box = natural ? imageBox(crop, natural.w, natural.h, CROP_VIEW) : null;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-col items-center gap-1 text-center">
        <h3 className="text-[16px] font-bold text-(--color-primary-blue-dark)">
          {t('profile.crop.title')}
        </h3>
        <p id={hintId} className="text-[13px] font-medium text-(--color-text-secondary)">
          {t('profile.crop.hint')}
        </p>
      </div>

      <div
        ref={viewRef}
        tabIndex={0}
        role="group"
        aria-label={t('profile.crop.area')}
        aria-describedby={hintId}
        data-testid="avatar-crop-view"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        className="relative shrink-0 cursor-grab touch-none overflow-hidden rounded-2xl bg-black/85 select-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
        style={{ width: CROP_VIEW, height: CROP_VIEW }}
      >
        <img
          ref={imageRef}
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) => {
            const w = e.currentTarget.naturalWidth;
            const h = e.currentTarget.naturalHeight;
            if (!w || !h) {
              setFailed(true);
              return;
            }
            setNatural({ w, h });
            setCrop((c) => clampCrop(c, w, h, CROP_VIEW));
          }}
          onError={() => setFailed(true)}
          className="pointer-events-none absolute max-w-none"
          style={
            box
              ? { left: box.left, top: box.top, width: box.width, height: box.height }
              : { opacity: 0 }
          }
        />
        {/* Everything outside the circle is dimmed: the circle is the avatar. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/90"
          style={{ boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)' }}
        />
      </div>

      <div className="flex w-full max-w-[256px] items-center gap-2.5 text-(--color-text-secondary)">
        <MagnifyingGlassMinus size={18} aria-hidden />
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          disabled={!natural}
          aria-label={t('profile.crop.zoom')}
          onChange={(e) => zoomTo(() => Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-(--color-primary-blue-solid) disabled:opacity-50"
        />
        <MagnifyingGlassPlus size={18} aria-hidden />
      </div>

      {failed && (
        <p
          role="alert"
          className="text-center text-[13px] font-semibold text-(--color-profile-danger)"
        >
          {t('profile.crop.loadFailed')}
        </p>
      )}

      <div className="flex w-full justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="h-11 rounded-2xl border border-(--color-auth-field-border) bg-(--color-surface) px-5 text-[15px] font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-hover-wash) disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          onClick={() => void handleUse()}
          disabled={!natural || failed || busy}
          className="h-11 rounded-2xl bg-(--color-primary-blue-solid) px-5 text-[15px] font-semibold text-white shadow-[0_8px_14px_rgba(43,92,250,0.22)] transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {t('profile.crop.use')}
        </button>
      </div>
    </div>
  );
};
