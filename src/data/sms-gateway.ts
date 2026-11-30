import { supabase } from '@/lib/supabase';

/**
 * Asks the server (Edge Function "sms-send") to text an SMS family from the gateway phone:
 * the address and code when the donor accepts, or a "not available" note when they decline.
 * Returns false if it couldn't be sent (the donor can still send it from their own phone).
 */
export async function gatewaySms(requestId: string, kind: 'accepted' | 'declined') {
  if (!supabase) return false;
  try {
    const { error } = await supabase.functions.invoke('sms-send', { body: { requestId, kind } });
    if (error) console.warn('[sms] gateway', error.message);
    return !error;
  } catch {
    return false;
  }
}
