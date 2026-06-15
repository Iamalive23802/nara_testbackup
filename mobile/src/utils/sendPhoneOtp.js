import {
  isFirebaseOnlyOtpMode,
  sendFirebasePhoneOtp,
  shouldUseFirebaseForOtp,
} from '../services/firebasePhoneAuth';

export function isFirebaseSideloadVerificationError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('missing-client-identifier') ||
    msg.includes('play integrity') ||
    msg.includes('recaptcha failed') ||
    msg.includes('cannot verify this app')
  );
}

/**
 * Send OTP via Firebase on device, or fall back to backend SMS when configured.
 * Returns { channel: 'firebase'|'backend', confirmation }.
 */
export async function sendPhoneOtp({ mobile10, sendBackendOtp, fetchOtpConfig }) {
  const tryFirebase = isFirebaseOnlyOtpMode() || shouldUseFirebaseForOtp();

  if (tryFirebase) {
    try {
      const confirmation = await sendFirebasePhoneOtp(mobile10);
      return { channel: 'firebase', confirmation };
    } catch (err) {
      let canFallback = false;
      try {
        const config = await fetchOtpConfig?.();
        canFallback = Boolean(config?.backend_sms_fallback || config?.backend_sends_sms);
      } catch {
        canFallback = false;
      }
      if (isFirebaseSideloadVerificationError(err) && canFallback && sendBackendOtp) {
        await sendBackendOtp(mobile10);
        return { channel: 'backend', confirmation: null };
      }
      throw err;
    }
  }

  await sendBackendOtp(mobile10);
  return { channel: 'backend', confirmation: null };
}
