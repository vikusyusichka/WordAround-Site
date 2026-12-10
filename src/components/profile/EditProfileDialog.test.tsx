/* Picking a profile photo now goes through a crop step: the learner sees how
   the circle will cut it before anything is saved, and can go back to it. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  user: { uid: 'u1', email: 'anna@example.com', photoURL: null as string | null },
  cropToBlob: vi.fn(),
  uploadAvatar: vi.fn(),
  saveProfile: vi.fn(),
  updateProfile: vi.fn(),
  refreshAuthState: vi.fn(),
}));

vi.mock('@/lib/firebase', () => ({ auth: { currentUser: mocks.user } }));
vi.mock('firebase/auth', () => ({ updateProfile: mocks.updateProfile }));
vi.mock('@/lib/userProfileService', () => ({
  uploadAvatar: mocks.uploadAvatar,
  saveProfile: mocks.saveProfile,
}));
vi.mock('@/stores/sessionStore', () => ({
  useSessionStore: { getState: () => ({ refreshAuthState: mocks.refreshAuthState }) },
}));
vi.mock('@/lib/avatarCrop', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/avatarCrop')>()),
  cropToBlob: mocks.cropToBlob,
}));

import '@/lib/i18n';
import { EditProfileDialog } from './EditProfileDialog';

let urls = 0;
const croppedBlob = new Blob(['cropped'], { type: 'image/jpeg' });

beforeEach(() => {
  urls = 0;
  /* jsdom has no blob URLs; each file is isolated, so plain assignment is fine. */
  URL.createObjectURL = vi.fn(() => `blob:url-${++urls}`);
  URL.revokeObjectURL = vi.fn();
  mocks.cropToBlob.mockReset().mockResolvedValue(croppedBlob);
  mocks.uploadAvatar.mockReset().mockResolvedValue('https://storage.example/avatar.jpg?v=1');
  mocks.saveProfile.mockReset().mockResolvedValue(undefined);
  mocks.updateProfile.mockReset().mockResolvedValue(undefined);
  mocks.refreshAuthState.mockReset().mockResolvedValue(undefined);
});

afterEach(() => vi.unstubAllGlobals());

const renderDialog = () => {
  const onClose = vi.fn();
  const view = render(
    <EditProfileDialog
      open
      email="anna@example.com"
      displayName="Anna"
      photoURL={null}
      onClose={onClose}
    />,
  );
  const fileInput =
    view.container.ownerDocument.querySelector<HTMLInputElement>('input[type="file"]')!;
  return { onClose, fileInput };
};

/* A plain change event, as the browser sends when the file chooser closes.
   (userEvent.upload also puts focus back on the hidden input afterwards,
   which a real picker opened from the button does not.) */
const pick = (fileInput: HTMLInputElement) =>
  act(async () => {
    fireEvent.change(fileInput, {
      target: { files: [new File(['raw'], 'me.png', { type: 'image/png' })] },
    });
  });

const loadPicture = (width: number, height: number) => {
  const img = screen.getByTestId('avatar-crop-view').querySelector('img')!;
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width });
  Object.defineProperty(img, 'naturalHeight', { configurable: true, value: height });
  fireEvent.load(img);
  return img;
};

describe('EditProfileDialog photo', () => {
  it('opens the crop step as soon as a picture is picked', async () => {
    const { fileInput } = renderDialog();
    await pick(fileInput);

    expect(screen.getByRole('heading', { name: 'Adjust your photo' })).toBeInTheDocument();
    expect(screen.getByTestId('avatar-crop-view').querySelector('img')).toHaveAttribute(
      'src',
      'blob:url-1',
    );
    /* Focus is on the picture, so the arrow keys move it right away. */
    expect(screen.getByTestId('avatar-crop-view')).toHaveFocus();
    /* Only the crop step shows meanwhile: no Save that would skip it. */
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('leaves the crop step, not the dialog, on Escape — and keeps no photo', async () => {
    const { fileInput, onClose } = renderDialog();
    await pick(fileInput);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('heading', { name: 'Adjust your photo' })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    /* Focus goes back to where the learner was. */
    expect(screen.getByRole('button', { name: 'Change photo' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Adjust' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('shows the cropped picture, lets it be adjusted again, and uploads that crop', async () => {
    const user = userEvent.setup();
    const { fileInput, onClose } = renderDialog();
    await pick(fileInput);
    loadPicture(1000, 500);
    fireEvent.change(screen.getByRole('slider', { name: 'Zoom' }), { target: { value: '2' } });
    await user.click(screen.getByRole('button', { name: 'Use photo' }));

    /* Back on the form, the avatar shows the cropped square. */
    expect(screen.queryByRole('heading', { name: 'Adjust your photo' })).not.toBeInTheDocument();
    expect(mocks.cropToBlob).toHaveBeenCalledOnce();
    const preview = screen.getByRole('dialog').querySelector('img')!;
    expect(preview).toHaveAttribute('src', 'blob:url-2');
    expect(screen.getByRole('button', { name: 'Choose another' })).toBeInTheDocument();

    /* "Adjust" reopens the same picture where it was left. */
    await user.click(screen.getByRole('button', { name: 'Adjust' }));
    const img = loadPicture(1000, 500);
    expect(img.style.width).toBe('1024px');
    await user.click(screen.getByRole('button', { name: 'Use photo' }));

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.uploadAvatar).toHaveBeenCalledWith('u1', croppedBlob);
    expect(mocks.updateProfile).toHaveBeenCalledWith(mocks.user, {
      photoURL: 'https://storage.example/avatar.jpg?v=1',
    });
    expect(mocks.saveProfile).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ photoURL: 'https://storage.example/avatar.jpg?v=1' }),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('uploads nothing when the crop step is cancelled', async () => {
    const user = userEvent.setup();
    const { fileInput } = renderDialog();
    await pick(fileInput);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    /* Only the name changes, so Save still works — without a photo. */
    await user.clear(screen.getByRole('textbox'));
    await user.type(screen.getByRole('textbox'), 'Anna K');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.uploadAvatar).not.toHaveBeenCalled();
    expect(mocks.updateProfile).toHaveBeenCalledWith(mocks.user, { displayName: 'Anna K' });
  });

  it('takes the same file again after it was cancelled', async () => {
    const user = userEvent.setup();
    const { fileInput } = renderDialog();
    await pick(fileInput);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    /* The input was emptied, so picking the same picture fires again. */
    expect(fileInput.value).toBe('');
    await pick(fileInput);
    expect(screen.getByRole('heading', { name: 'Adjust your photo' })).toBeInTheDocument();
  });
});

/* QA: an empty name, or only spaces, quietly replaced "Anna" with nothing. */
describe('EditProfileDialog name', () => {
  it('won’t save a name wiped to blank or spaces, and says why', async () => {
    const user = userEvent.setup();
    renderDialog();
    const field = screen.getByRole('textbox');

    await user.clear(field);
    await user.type(field, '   ');
    expect(screen.getByRole('alert')).toHaveTextContent('Name is required');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.type(field, 'Ann');
    expect(screen.queryByText('Name is required')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.updateProfile).toHaveBeenCalledWith(mocks.user, { displayName: 'Ann' });
  });
});
