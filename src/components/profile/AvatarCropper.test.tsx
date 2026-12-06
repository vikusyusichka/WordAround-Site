/* The crop step for a new profile photo: the learner sees what the avatar
   circle will show and can move and zoom the picture before it is saved. */
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cropToBlob = vi.hoisted(() => vi.fn());
vi.mock('@/lib/avatarCrop', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/avatarCrop')>()),
  cropToBlob,
}));

import '@/lib/i18n';
import { AvatarCropper } from './AvatarCropper';

/* jsdom has no PointerEvent, so fireEvent.pointer* would carry no position. */
if (!('PointerEvent' in window)) {
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  Object.assign(window, { PointerEvent: TestPointerEvent });
}

/* jsdom loads no pictures: give the <img> a size and fire its load event. */
const loadPicture = (width: number, height: number) => {
  const img = screen.getByTestId('avatar-crop-view').querySelector('img')!;
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width });
  Object.defineProperty(img, 'naturalHeight', { configurable: true, value: height });
  fireEvent.load(img);
  return img;
};

const renderCropper = (props: Partial<React.ComponentProps<typeof AvatarCropper>> = {}) => {
  const onCancel = vi.fn();
  const onDone = vi.fn();
  render(<AvatarCropper src="blob:picked" onCancel={onCancel} onDone={onDone} {...props} />);
  return { onCancel, onDone };
};

beforeEach(() => {
  cropToBlob.mockReset();
  cropToBlob.mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }));
});

describe('AvatarCropper', () => {
  it('shows the picture filling the square, centred, once it has loaded', () => {
    renderCropper();
    expect(screen.getByRole('heading', { name: 'Adjust your photo' })).toBeInTheDocument();
    /* Nothing can be saved before the picture is there. */
    expect(screen.getByRole('button', { name: 'Use photo' })).toBeDisabled();

    /* 1000 × 500 covers the 256 square at 512 × 256. */
    const img = loadPicture(1000, 500);
    expect(img.style.width).toBe('512px');
    expect(img.style.height).toBe('256px');
    expect(img.style.left).toBe('-128px');
    expect(img.style.top).toBe('0px');
    expect(screen.getByRole('button', { name: 'Use photo' })).toBeEnabled();
  });

  it('moves the picture with the arrow keys, but never past its edge', async () => {
    const user = userEvent.setup();
    renderCropper();
    const img = loadPicture(1000, 500);
    const view = screen.getByRole('group', { name: /Photo position/ });

    view.focus();
    await user.keyboard('{ArrowRight}');
    expect(img.style.left).toBe('-120px');
    /* Shift moves four times as far; the edge stops it at 0. */
    await user.keyboard(
      '{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}',
    );
    expect(img.style.left).toBe('0px');
    /* There is nothing above or below to show at zoom 1. */
    await user.keyboard('{ArrowDown}');
    expect(img.style.top).toBe('0px');
  });

  it('moves the picture when it is dragged', () => {
    renderCropper();
    const img = loadPicture(1000, 500);
    const view = screen.getByTestId('avatar-crop-view');

    fireEvent.pointerDown(view, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(view, { pointerId: 1, clientX: 70, clientY: 100 });
    fireEvent.pointerUp(view, { pointerId: 1 });
    expect(img.style.left).toBe('-158px');

    /* A move after the finger is lifted does nothing. */
    fireEvent.pointerMove(view, { pointerId: 1, clientX: 0, clientY: 100 });
    expect(img.style.left).toBe('-158px');
  });

  it('zooms with the slider and with + and −', async () => {
    const user = userEvent.setup();
    renderCropper();
    const img = loadPicture(1000, 500);

    fireEvent.change(screen.getByRole('slider', { name: 'Zoom' }), { target: { value: '2' } });
    expect(img.style.width).toBe('1024px');

    screen.getByTestId('avatar-crop-view').focus();
    await user.keyboard('-');
    expect(parseFloat(img.style.width)).toBeCloseTo(972.8);
    await user.keyboard('+');
    expect(parseFloat(img.style.width)).toBeCloseTo(1024);
  });

  it('carries on from where the picture was left last time', () => {
    renderCropper({ initialCrop: { zoom: 2, x: 50, y: 0 } });
    const img = loadPicture(1000, 500);
    expect(img.style.width).toBe('1024px');
    expect(img.style.left).toBe(`${128 - 512 + 50}px`);
  });

  it('hands over exactly the square the view shows', async () => {
    const user = userEvent.setup();
    const { onDone } = renderCropper();
    const img = loadPicture(1000, 500);

    await user.click(screen.getByRole('button', { name: 'Use photo' }));
    expect(cropToBlob).toHaveBeenCalledOnce();
    const [source, square] = cropToBlob.mock.calls[0];
    expect(source).toBe(img);
    expect(square.sx).toBeCloseTo(250);
    expect(square.sy).toBeCloseTo(0);
    expect(square.size).toBeCloseTo(500);
    expect(onDone).toHaveBeenCalledWith(expect.any(Blob), { zoom: 1, x: 0, y: 0 });
  });

  it('says so when the picture cannot be opened', () => {
    renderCropper();
    fireEvent.error(screen.getByTestId('avatar-crop-view').querySelector('img')!);
    expect(screen.getByRole('alert')).toHaveTextContent('This picture can’t be opened');
    expect(screen.getByRole('button', { name: 'Use photo' })).toBeDisabled();
  });

  it('says so when the cropped picture cannot be made', async () => {
    const user = userEvent.setup();
    cropToBlob.mockRejectedValue(new Error('no canvas'));
    const { onDone } = renderCropper();
    loadPicture(1000, 500);

    await user.click(screen.getByRole('button', { name: 'Use photo' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('goes back without a photo on Cancel', async () => {
    const user = userEvent.setup();
    const { onCancel, onDone } = renderCropper();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onDone).not.toHaveBeenCalled();
  });
});
