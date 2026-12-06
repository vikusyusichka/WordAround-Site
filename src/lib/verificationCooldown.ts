/* Firebase refuses a verification email asked for too soon after the last
   one: "Resend Email" pressed right after signing up (which already sent one)
   answered "Too many attempts. Try again later" (QA). The button now waits out
   a minute after each email instead of inviting that error.

   Kept in localStorage, because the limit is Firebase's and does not reset
   when the page is reloaded. */
const KEY = 'wa.verify.sentAt';

export const RESEND_COOLDOWN_MS = 60_000;

export const markVerificationSent = (now: number = Date.now()): void => {
  try {
    localStorage.setItem(KEY, String(now));
  } catch {
    /* storage unavailable — the button just never waits */
  }
};

/** Whole seconds until another email may be asked for; 0 when it may now. */
export const resendSecondsLeft = (now: number = Date.now()): number => {
  try {
    const sentAt = Number(localStorage.getItem(KEY));
    if (!Number.isFinite(sentAt) || sentAt <= 0) return 0;
    const left = Math.ceil((sentAt + RESEND_COOLDOWN_MS - now) / 1000);
    /* A clock moved back must not lock the button for longer than a minute. */
    return Math.min(Math.max(left, 0), RESEND_COOLDOWN_MS / 1000);
  } catch {
    return 0;
  }
};
