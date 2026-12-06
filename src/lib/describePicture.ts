/* Describe Picture image service — web port of DescribePictureImageService.
   The Unsplash key lives only in the Worker; the client just POSTs and gets back
   an image URL plus the attribution Unsplash's API terms require us to show. */
import { env } from '@/lib/env';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';
import { workerHeaders } from '@/lib/workerAuth';
import type { SpeakingContext } from '@/lib/speakingTypes';

export const RANDOM_IMAGE_PATH = '/api/describe-picture/random-image';
const TIMEOUT_MS = 20_000;

export interface DescribePictureImage {
  id: string;
  imageURL: string;
  authorName: string;
  authorURL: string;
  /** A short text of what the photo shows (Unsplash's alt text), so the
      feedback can tell whether a description is about this photo at all. Null
      while the Worker does not send one — then that is not checked. */
  description: string | null;
}

export type DescribePictureErrorCode =
  | 'network'
  | 'server-error'
  | 'rate-limited'
  | 'invalid-response'
  | 'no-image';

export interface DescribePictureError extends Error {
  code: DescribePictureErrorCode;
  status?: number;
}

const makeError = (
  code: DescribePictureErrorCode,
  message: string,
  status?: number,
): DescribePictureError =>
  Object.assign(new Error(message), { code, status }) as DescribePictureError;

interface RandomImageDTO {
  id?: string;
  imageURL?: string;
  authorName?: string;
  authorURL?: string;
  /* Either name works, so the Worker can pass Unsplash's fields through. */
  description?: string | null;
  altDescription?: string | null;
  error?: string;
}

/** Unsplash's alt text is the plainer one ("a snowy mountain under a blue
    sky"); its description is the photographer's caption. Both if both differ. */
const photoDescription = (dto: RandomImageDTO): string | null => {
  const parts = [dto.altDescription, dto.description]
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter((s, i, all) => s.length > 0 && all.indexOf(s) === i);
  return parts.length > 0 ? parts.join('. ').slice(0, 400) : null;
};

/* Fixed context for feedback — Describe Picture is a monologue, so the prompt
   tells the model there is no interlocutor. Verbatim from iOS pictureContext. */
export const PICTURE_CONTEXT: SpeakingContext = {
  kind: 'topic',
  topic: {
    title: 'Describe a picture',
    description: 'Describe what you can see in a picture.',
    firstAIMessage: 'Describe what you can see in this picture.',
    promptContext:
      "The learner is describing a photograph aloud. Evaluate their spoken description: people, objects, actions, colours and emotions they mention. There is no AI interlocutor — judge only the learner's monologue.",
    category: 'Describe Picture',
  },
};

/* The five things iOS nudges the learner to mention. */
export const PICTURE_PROMPT_HINTS: { icon: string; key: string }[] = [
  { icon: 'person.2.fill', key: 'people' },
  { icon: 'cube.box.fill', key: 'objects' },
  { icon: 'figure.walk', key: 'actions' },
  { icon: 'paintpalette.fill', key: 'colors' },
  { icon: 'heart.fill', key: 'emotions' },
];

export const fetchRandomImage = async (
  signal?: AbortSignal,
): Promise<DescribePictureImage> => {
  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${env.aiWorkerUrl}${RANDOM_IMAGE_PATH}`,
      { method: 'POST', headers: await workerHeaders({ Accept: 'application/json' }) },
      { timeoutMs: TIMEOUT_MS, signal },
    );
  } catch (e) {
    throw makeError('network', e instanceof Error ? e.message : 'Network error');
  }

  if (response.status === 429) {
    throw makeError('rate-limited', 'Too many requests. Please try again shortly.', 429);
  }

  let dto: RandomImageDTO;
  try {
    dto = (await response.json()) as RandomImageDTO;
  } catch {
    throw makeError('invalid-response', 'The image service returned an unexpected response.');
  }

  if (!response.ok) {
    throw makeError(
      'server-error',
      dto.error?.trim() || `Image service error (${response.status}).`,
      response.status,
    );
  }

  const id = dto.id?.trim() ?? '';
  const imageURL = dto.imageURL?.trim() ?? '';
  if (id.length === 0 || imageURL.length === 0) {
    throw makeError('no-image', 'No image was available. Please try again.');
  }

  return {
    id,
    imageURL,
    authorName: dto.authorName?.trim() ? dto.authorName.trim() : 'Unknown',
    authorURL: dto.authorURL?.trim() ? dto.authorURL.trim() : 'https://unsplash.com',
    description: photoDescription(dto),
  };
};
