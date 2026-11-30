// Dastarkhawan brand tokens — the user's chosen palette (2026-11-17):
// deep green #2F5D46 for text and main actions, cream #F3EDE0 background,
// sand beige #D8CBB0 for secondary elements. Use these everywhere.
//
// Dark mode (2026-11-25): the same names have a dark palette. `Colors.x` always gives the
// colour of the active scheme, and styles are written inside `themed(() => StyleSheet.create(...))`
// so they are built again for each scheme. The theme provider sets the scheme and redraws the app.
const light = {
  bg: '#F3EDE0', // cream page background
  surface: '#FBF8F1', // cards on top of the cream
  ink: '#2F5D46', // deep green — main text
  muted: '#5B6B60', // secondary text (readable on cream)
  line: '#D8CBB0', // borders
  primary: '#2F5D46', // deep green — main buttons and dark fills (white text on top)
  primaryDark: '#234836',
  primarySoft: '#D8CBB0', // sand beige — icon boxes, chips
  accentSoft: '#E9E1CF', // lighter sand for secondary icon boxes
  onDark: '#FFFFFF', // text on deep green
  onDarkMuted: '#E6DCC6', // secondary text on deep green
  danger: '#B42318', // errors, delete
  placeholder: '#8A958D', // hint text inside inputs
};
type Palette = { [K in keyof typeof light]: string };

const dark: Palette = {
  bg: '#111915', // near-black green page
  surface: '#1A2620', // cards
  ink: '#ECE5D4', // cream text
  muted: '#A8B4AB',
  line: '#33443A',
  primary: '#3F7A5B', // green buttons, still white text on top
  primaryDark: '#2F5D46',
  primarySoft: '#2B3A32',
  accentSoft: '#223029',
  onDark: '#FFFFFF',
  onDarkMuted: '#D3E0D7',
  danger: '#FF8A7A',
  placeholder: '#7D8A82',
};

export type Scheme = 'light' | 'dark';
const palettes: Record<Scheme, Palette> = { light, dark };
let active: Scheme = 'light';

/** Called by the theme provider before the app draws. */
export function setActiveScheme(scheme: Scheme) {
  active = scheme;
}
export function activeScheme(): Scheme {
  return active;
}

/** Colours of the active scheme (light or dark). Read them while drawing, not once at the top of a file. */
export const Colors = Object.defineProperties(
  {} as Readonly<Palette>,
  Object.fromEntries(
    (Object.keys(light) as (keyof Palette)[]).map((k) => [k, { enumerable: true, get: () => palettes[active][k] }]),
  ),
);

/**
 * Styles (or any style object) that follow the active scheme: built once per scheme, on first use.
 * Usage: `const styles = themed(() => StyleSheet.create({ ... }))`.
 */
export function themed<T extends object>(build: () => T): T {
  const cache: Partial<Record<Scheme, T>> = {};
  const current = (): T => (cache[active] ??= build());
  // An object whose every key reads the active scheme's value (the keys are the same in both).
  // Plain getters, not a Proxy: React Native freezes style objects, which a Proxy can't survive.
  const out = {} as T;
  for (const key of Object.keys(current())) {
    Object.defineProperty(out, key, { enumerable: true, get: () => current()[key as keyof T] });
  }
  return out;
}

export const Fonts = {
  regular: 'Manrope_400Regular',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extrabold: 'Manrope_800ExtraBold',
  script: 'GrandHotel_400Regular', // the "Dastarkhawan" wordmark (the user's chosen font)
} as const;

// ONE type scale for the whole app (user's rule, 2026-11-17): the role-card sizes.
// Headings, buttons and card titles = 14; body, labels and small text = 12.
// Only the script "Dastarkhawan" wordmark and the OTP digits are bigger.
export const Type = {
  title: 14,
  body: 12,
} as const;

export const Radius = {
  sm: 12,
  md: 16,
  lg: 20,
  pill: 999,
} as const;
