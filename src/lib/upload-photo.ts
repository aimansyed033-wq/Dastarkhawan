import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { supabase } from './supabase';

/**
 * Uploads a photo picked on this phone into the user's own folder of the `food-photos` bucket
 * and returns its public URL (undefined if it fails; posting still works without a photo).
 * The file is read with expo-file-system: on the phone `fetch(file://…).arrayBuffer()` can fail
 * silently, which is why food photos never showed up.
 */
export async function uploadPhoto(uid: string, uri: string, name: string): Promise<string | undefined> {
  if (!supabase || /^https?:/.test(uri)) return undefined;
  try {
    const body = Platform.OS === 'web' ? await (await fetch(uri)).arrayBuffer() : await new File(uri).arrayBuffer();
    const path = `${uid}/${name}-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('food-photos').upload(path, body, { contentType: 'image/jpeg' });
    if (error) throw error;
    return supabase.storage.from('food-photos').getPublicUrl(path).data.publicUrl;
  } catch (e) {
    if (__DEV__) console.log('[photo] upload failed:', e instanceof Error ? e.message : e);
    return undefined;
  }
}
