import { Linking, Platform } from 'react-native';

// SMS for people with a keypad phone and no internet.
// Plan (decided 2026-11-18): replies go from Dastarkhawan's own SIM bundle while it
// lasts, and after that from the donor's phone — the app opens a ready-written SMS and
// the donor just taps Send. The bundle counter lives in sms-sim.tsx.
//
// SMS text is in simple Urdu script (decided 2026-11-28): the people it is for read Urdu,
// not Roman Urdu. Urdu SMS fit fewer characters (about 70 per part), so replies stay short.

/**
 * The number people text "KHANA <area>" to: the gateway phone's number from .env.local
 * (EXPO_PUBLIC_SMS_NUMBER=03xx...), or the demo short code until it is set up.
 */
export const SHORT_CODE = process.env.EXPO_PUBLIC_SMS_NUMBER || '8040';

/** A real SMS gateway is set up (supabase/functions/sms-in and sms-send). */
export const smsGatewayOn = !!process.env.EXPO_PUBLIC_SMS_NUMBER;

/** The simulator's pretend keypad phone. Nothing is ever really sent to it. */
export const SIM_PHONE = '+923000000000';

/** Opens the phone's SMS app with the message already written. */
export function openSms(phone: string | undefined, body: string) {
  // iOS separates the body with "&", Android with "?".
  const sep = Platform.OS === 'ios' ? '&' : '?';
  return Linking.openURL(`sms:${phone ?? ''}${sep}body=${encodeURIComponent(body)}`);
}

/** "+923001234567" → "+92 300 ***4567", so the number isn't shown in full on screen. */
export function maskPhone(phone: string) {
  const d = phone.replace(/^\+92/, '');
  return `+92 ${d.slice(0, 3)} ***${d.slice(-4)}`;
}

/** "House 12, Samanabad Multan" + "Samanabad Multan" → the area isn't written twice. */
export function fullAddress(address: string, area: string) {
  const a = address.trim();
  return !area.trim() || a.toLowerCase().includes(area.trim().toLowerCase()) ? a : `${a}، ${area.trim()}`;
}

/** 130 → "2 گھنٹے 10 منٹ" */
export function urduTime(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} منٹ`;
  return m ? `${h} گھنٹے ${m} منٹ` : `${h} گھنٹے`;
}

/** The SMS that tells someone where to collect the food and which code to say. */
export function claimSmsText(o: {
  dish: string;
  servings: number;
  address: string;
  area: string;
  code: string;
  minutesLeft: number;
}) {
  // Same simple Urdu as the gateway's SMS (supabase/functions/sms-send).
  const people = o.servings === 1 ? '1 شخص' : `${o.servings} لوگوں`;
  return (
    `دسترخوان\n\nڈونر مان گیا! آپ کا کھانا تیار ہے:\n${o.dish}، ${people} کے لیے\n\n` +
    `پتہ:\n${fullAddress(o.address, o.area)}\n\n` +
    `کھانا لیتے وقت یہ کوڈ بتائیں:\n${o.code}\n\n` +
    `${urduTime(o.minutesLeft)} کے اندر پہنچ جائیں۔`
  );
}
