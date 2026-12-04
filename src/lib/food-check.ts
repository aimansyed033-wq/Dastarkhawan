import { supabase } from './supabase';

// The AI look at a food photo (Edge Function "food-photo-check", Google Gemini vision): what the dish
// is, roughly how many people it feeds, and whether it looks like food at all or looks spoiled.
// Only a suggestion: the donor can change everything, and the safety box stays theirs to tick.

export type FoodCheck = {
  isFood: boolean;
  dishEn: string;
  dishUr: string;
  servings: number;
  looksSpoiled: boolean;
  concern: string;
};

/** null = no answer (demo mode, no internet, or the function isn't set up): posting still works. */
export async function checkFoodPhoto(base64: string, mediaType = 'image/jpeg'): Promise<FoodCheck | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.functions.invoke('food-photo-check', {
      body: { image: base64, mediaType },
    });
    if (error || !data?.ok) {
      if (__DEV__) {
        // For an HTTP error the function's own reply is in error.context (a Response).
        const ctx = (error as { context?: Response } | null)?.context;
        const body = ctx && typeof ctx.text === 'function' ? await ctx.text().catch(() => '') : '';
        console.log(
          '[food check] no answer:',
          error?.message ?? data?.reason,
          ctx?.status ?? data?.status ?? '',
          (body || data?.detail || '').slice(0, 300),
          `image ${Math.round(base64.length / 1024)} KB base64`,
        );
      }
      return null;
    }
    return {
      isFood: !!data.isFood,
      dishEn: String(data.dishEn ?? ''),
      dishUr: String(data.dishUr ?? ''),
      servings: Number(data.servings) || 1,
      looksSpoiled: !!data.looksSpoiled,
      concern: String(data.concern ?? ''),
    };
  } catch (e) {
    if (__DEV__) console.log('[food check] failed:', e instanceof Error ? e.message : e);
    return null;
  }
}
