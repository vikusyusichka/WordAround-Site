/* The Test settings last used (how many questions, which way, which kinds),
   kept in this browser so the next test starts the same way. */
import { DEFAULT_SET_TEST_SETTINGS, SET_TEST_TYPES, type SetTestSettings } from '@/lib/setTestSession';

const SETTINGS_KEY = 'wordaround.setTest.settings';

const storage = (): Storage | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // blocked storage (some private modes)
  }
};

export const loadSetTestSettings = (): SetTestSettings => {
  try {
    const raw = storage()?.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SET_TEST_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SetTestSettings>;
    const types = SET_TEST_TYPES.filter((t) => parsed.types?.includes(t));
    return {
      count:
        typeof parsed.count === 'number' && parsed.count > 0
          ? Math.round(parsed.count)
          : DEFAULT_SET_TEST_SETTINGS.count,
      direction: parsed.direction === 'translationToWord' ? 'translationToWord' : 'wordToTranslation',
      types: types.length > 0 ? types : DEFAULT_SET_TEST_SETTINGS.types,
    };
  } catch {
    return DEFAULT_SET_TEST_SETTINGS;
  }
};

export const saveSetTestSettings = (settings: SetTestSettings): void => {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* full or blocked: the next test starts from the defaults */
  }
};
