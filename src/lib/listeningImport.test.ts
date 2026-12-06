/* QA: a 0-byte MP4 was taken and only failed on the server, as
   "No file was uploaded." */
import { describe, expect, it, vi } from 'vitest';

const saveListeningMedia = vi.hoisted(() => vi.fn());
vi.mock('@/lib/listeningStore', () => ({ saveListeningMedia }));

import { importListeningVideo, ListeningImportError } from './listeningImport';

const rejectionOf = async (file: File) => {
  try {
    await importListeningVideo(file);
  } catch (e) {
    return e;
  }
  throw new Error('expected the import to fail');
};

describe('importListeningVideo', () => {
  it('turns down an empty file before storing it', async () => {
    const error = await rejectionOf(new File([], 'clip.mp4', { type: 'video/mp4' }));
    expect(error).toBeInstanceOf(ListeningImportError);
    expect(error).toMatchObject({ code: 'empty', messageKey: 'listening.importErrors.empty' });
    expect(saveListeningMedia).not.toHaveBeenCalled();
  });

  it('names the formats it takes, for the screen to translate', async () => {
    const error = await rejectionOf(new File(['x'], 'notes.txt'));
    expect(error).toMatchObject({
      code: 'unsupportedFormat',
      messageKey: 'listening.importErrors.format.video',
    });
  });
});
