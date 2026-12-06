import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  currentUser: null as null | { uid: string },
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  sendEmailVerification: state.sendEmailVerification,
  sendPasswordResetEmail: state.sendPasswordResetEmail,
}));
vi.mock('./firebase', () => ({
  auth: {
    get currentUser() {
      return state.currentUser;
    },
  },
  googleProvider: {},
}));

import { resendVerification, sendPasswordReset, withContinueUrlFallback } from '@/lib/authService';

const coded = (code: string) => Object.assign(new Error(code), { code });

describe('withContinueUrlFallback', () => {
  it('sends once with the continue-URL when Firebase accepts it', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    await withContinueUrlFallback(send, { url: 'http://localhost:5173/home' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ url: 'http://localhost:5173/home' });
  });

  it.each(['auth/unauthorized-continue-uri', 'auth/invalid-continue-uri', 'auth/unauthorized-domain'])(
    'retries without the continue-URL on %s',
    async (code) => {
      const send = vi.fn().mockRejectedValueOnce(coded(code)).mockResolvedValueOnce(undefined);
      await withContinueUrlFallback(send, { url: 'http://127.0.0.1:5173/home' });
      expect(send).toHaveBeenCalledTimes(2);
      expect(send).toHaveBeenLastCalledWith();
    },
  );

  it('does not retry other errors', async () => {
    const send = vi.fn().mockRejectedValue(coded('auth/too-many-requests'));
    await expect(withContinueUrlFallback(send, { url: 'x' })).rejects.toMatchObject({
      code: 'auth/too-many-requests',
    });
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('emails sent from a host Firebase does not allow', () => {
  beforeEach(() => {
    state.currentUser = { uid: 'u1' };
    state.sendEmailVerification.mockReset();
    state.sendPasswordResetEmail.mockReset();
  });

  it('resendVerification still sends the email', async () => {
    state.sendEmailVerification
      .mockRejectedValueOnce(coded('auth/unauthorized-continue-uri'))
      .mockResolvedValueOnce(undefined);
    await expect(resendVerification()).resolves.toBeUndefined();
    expect(state.sendEmailVerification).toHaveBeenLastCalledWith(state.currentUser, undefined);
  });

  it('sendPasswordReset still sends the email', async () => {
    state.sendPasswordResetEmail
      .mockRejectedValueOnce(coded('auth/unauthorized-continue-uri'))
      .mockResolvedValueOnce(undefined);
    await expect(sendPasswordReset(' a@b.co ')).resolves.toBeUndefined();
    expect(state.sendPasswordResetEmail).toHaveBeenLastCalledWith(expect.anything(), 'a@b.co', undefined);
  });
});
