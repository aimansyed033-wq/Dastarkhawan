import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { supabase } from './supabase';

async function readFile(uri: string) {
  return Platform.OS === 'web' ? await (await fetch(uri)).arrayBuffer() : await new File(uri).arrayBuffer();
}

/**
 * Uploads a photo picked on this phone into the user's own folder of the `food-photos` bucket
 * and returns its public URL (undefined if it fails; posting still works without a photo).
 * The file is read with expo-file-system: on the phone `fetch(file://…).arrayBuffer()` can fail
 * silently, which is why food photos never showed up.
 */
export async function uploadPhoto(uid: string, uri: string, name: string): Promise<string | undefined> {
  if (!supabase || /^https?:/.test(uri)) return undefined;
  try {
    const body = await readFile(uri);
    const path = `${uid}/${name}-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('food-photos').upload(path, body, { contentType: 'image/jpeg' });
    if (error) throw error;
    return supabase.storage.from('food-photos').getPublicUrl(path).data.publicUrl;
  } catch (e) {
    if (__DEV__) console.log('[photo] upload failed:', e instanceof Error ? e.message : e);
    return undefined;
  }
}

/**
 * A rider's licence / CNIC photo, into the PRIVATE `rider-docs` bucket (supabase/fix-015).
 * Returns the stored path (not a link anyone can open). Throws if it fails, because these
 * photos are required.
 */
export async function uploadPrivateDoc(uid: string, uri: string, name: string): Promise<string> {
  if (!supabase) return uri; // demo mode: keep the photo on this phone
  const body = await readFile(uri);
  const path = `${uid}/${name}-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('rider-docs').upload(path, body, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}
