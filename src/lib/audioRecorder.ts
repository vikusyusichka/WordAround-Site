/* Minimal MediaRecorder wrapper for Shadowing / Pronunciation: record the
   learner's voice, then hand back a blob URL they can play against the model
   audio. Web equivalent of the iOS AVAudioRecorder round-trip.

   Browsers disagree on container support (Chromium → webm/opus, Safari → mp4),
   so we pick the first supported mime type instead of hard-coding one. */

/* `no-microphone`: the browser sees no input device at all (QA: Claude's
   built-in browser exposes none); `busy`: there is one but it would not open
   (another app holds it, or the system blocked it). */
export type AudioRecorderErrorCode =
  | 'unsupported'
  | 'permission'
  | 'no-microphone'
  | 'busy'
  | 'failed';

export interface AudioRecorderError extends Error {
  code: AudioRecorderErrorCode;
}

const makeError = (code: AudioRecorderErrorCode, message: string): AudioRecorderError =>
  Object.assign(new Error(message), { code }) as AudioRecorderError;

const CANDIDATE_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

export const isAudioRecordingSupported = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.MediaRecorder !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia;

export const pickMimeType = (
  isSupported: (type: string) => boolean = (t) => window.MediaRecorder.isTypeSupported(t),
): string | undefined => CANDIDATE_MIME_TYPES.find(isSupported);

export interface AudioRecording {
  blob: Blob;
  url: string;
  mimeType: string;
  durationMs: number;
}

export interface AudioRecorder {
  /** Resolves with the recording once `stop()` is called. */
  stop: () => Promise<AudioRecording>;
  /** Abort without producing a recording; releases the mic. */
  cancel: () => void;
}

/** Turns a getUserMedia failure into something the learner can act on. */
export const micError = (e: unknown): AudioRecorderError => {
  const name = e instanceof Error || e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return makeError('permission', 'Microphone access is required to record.');
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return makeError('no-microphone', 'No microphone was found.');
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return makeError('busy', 'The microphone could not be opened.');
  }
  /* Unknown: leave its name where a tester can find it — the screen only
     says that recording did not start. */
  console.warn('Microphone could not start:', name || e);
  return makeError('failed', 'Could not start recording.');
};

/** Starts recording immediately. Rejects with an AudioRecorderError if the mic
    is unavailable or permission is denied. */
export const startAudioRecording = async (): Promise<AudioRecorder> => {
  if (!isAudioRecordingSupported()) {
    throw makeError('unsupported', 'Audio recording is not supported in this browser.');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    throw micError(e);
  }

  const releaseStream = () => stream.getTracks().forEach((t) => t.stop());

  const mimeType = pickMimeType();
  const chunks: BlobPart[] = [];
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.start();
  } catch (e) {
    /* Without this the mic stayed on after a recorder that would not start. */
    releaseStream();
    console.warn('Recording could not start:', e instanceof Error ? e.name : e);
    throw makeError('failed', 'Could not start recording.');
  }
  const startedAt = Date.now();
  let settled = false;

  return {
    stop: () =>
      new Promise<AudioRecording>((resolve, reject) => {
        if (settled) {
          reject(makeError('failed', 'Recorder already stopped.'));
          return;
        }
        settled = true;
        recorder.onstop = () => {
          releaseStream();
          const type = recorder.mimeType || mimeType || 'audio/webm';
          const blob = new Blob(chunks, { type });
          resolve({
            blob,
            url: URL.createObjectURL(blob),
            mimeType: type,
            durationMs: Date.now() - startedAt,
          });
        };
        recorder.onerror = () => {
          releaseStream();
          reject(makeError('failed', 'Recording failed.'));
        };
        try {
          recorder.stop();
        } catch {
          releaseStream();
          reject(makeError('failed', 'Recording failed.'));
        }
      }),
    cancel: () => {
      settled = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        /* already stopped — nothing to unwind */
      }
      releaseStream();
    },
  };
};
