import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Every alert the app shows is also kept here, newest first, so the "Notifications" page in the
// menu (like inDrive's) can list them later, even ones that came while alerts were switched off.

export type InboxItem = { id: string; title: string; body: string; at: number; read: boolean };

const KEY = 'dastarkhawan.inbox';
const MAX = 50;

let items: InboxItem[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function set(next: InboxItem[]) {
  items = next;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const saved: InboxItem[] = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
    // Anything added before the saved list finished loading stays on top.
    items = [...items, ...saved].slice(0, MAX);
    listeners.forEach((l) => l());
  } catch {
    // Nothing saved yet.
  }
}

export function addToInbox(title: string, body: string) {
  load();
  set(
    [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title, body, at: Date.now(), read: false },
      ...items,
    ].slice(0, MAX),
  );
}

export function markAllRead() {
  if (items.some((i) => !i.read)) set(items.map((i) => ({ ...i, read: true })));
}

export function clearInbox() {
  set([]);
}

export function useInbox() {
  return useSyncExternalStore(
    (changed) => {
      listeners.add(changed);
      load();
      return () => {
        listeners.delete(changed);
      };
    },
    () => items,
  );
}
