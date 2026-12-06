/* QA: "Resend Email" right after signing up answered "Too many attempts". */
import { beforeEach, describe, expect, it } from 'vitest';

import { RESEND_COOLDOWN_MS, markVerificationSent, resendSecondsLeft } from './verificationCooldown';

beforeEach(() => localStorage.clear());

describe('verificationCooldown', () => {
  it('lets the first email be asked for at once', () => {
    expect(resendSecondsLeft(1_000_000)).toBe(0);
  });

  it('waits a minute after an email, counting down in whole seconds', () => {
    markVerificationSent(1_000_000);
    expect(resendSecondsLeft(1_000_000)).toBe(60);
    expect(resendSecondsLeft(1_000_000 + 30_500)).toBe(30);
    expect(resendSecondsLeft(1_000_000 + RESEND_COOLDOWN_MS)).toBe(0);
  });

  it('never waits longer than a minute, even with the clock moved back', () => {
    markVerificationSent(1_000_000);
    expect(resendSecondsLeft(500_000)).toBe(60);
  });
});
