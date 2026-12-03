import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';

import { Fonts } from '@/constants/brand';

// The opening screen (the user's design, 2026-12-02): the app's dark green, then a cream
// dastarkhwan with an ornate floral border (like a nikkah-certificate frame, but lying sideways)
// unrolls from the middle, and "Dastarkhawan" appears on it in green. Then the normal app starts.
// Same colours in light and dark mode: it's the brand's moment.

const GREEN = '#2F5D46'; // the app's dark green
const GREEN_DEEP = '#234836';
const CREAM = '#F3EDE0'; // the light-mode page colour
const CREAM_LIGHT = '#FBF8F1';
const GOLD = '#C4A465';
const MINT = '#E4EEE7';

const START = 300;
const UNROLL = 1000;
const NAME_AT = START + UNROLL - 150;
const LEAVE_AT = 2900;
const DONE_AT = LEAVE_AT + 380;

export function MatSplash({ onDone }: { onDone: () => void }) {
  const { width: screen } = useWindowDimensions();
  const W = Math.min(screen - 48, 380);
  const H = Math.round(W * 0.62);
  const still = useReducedMotion();
  const open = useSharedValue(still ? 1 : 0);
  const name = useSharedValue(still ? 1 : 0);
  const gone = useSharedValue(0);

  useEffect(() => {
    if (!still) {
      open.value = withDelay(START, withTiming(1, { duration: UNROLL, easing: Easing.out(Easing.cubic) }));
      name.value = withDelay(NAME_AT, withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) }));
    }
    gone.value = withDelay(still ? 900 : LEAVE_AT, withTiming(1, { duration: 360 }));
    const timer = setTimeout(onDone, still ? 1300 : DONE_AT);
    return () => clearTimeout(timer);
  }, [open, name, gone, still, onDone]);

  const page = useAnimatedStyle(() => ({ opacity: 1 - gone.value }));
  const cloth = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(open.value, 0.02) }] }));
  const leftRoll = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0, 0.88, 1], [1, 1, 0]),
    transform: [{ translateX: -(open.value * W) / 2 }, { scaleX: interpolate(open.value, [0, 1], [1.4, 0.6]) }],
  }));
  const rightRoll = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0, 0.88, 1], [1, 1, 0]),
    transform: [{ translateX: (open.value * W) / 2 }, { scaleX: interpolate(open.value, [0, 1], [1.4, 0.6]) }],
  }));
  const title = useAnimatedStyle(() => ({
    opacity: name.value,
    transform: [{ translateY: (1 - name.value) * 8 }, { scale: 0.94 + name.value * 0.06 }],
  }));

  return (
    <Animated.View style={[styles.page, page]}>
      <StatusBar style="light" />
      <View style={{ width: W, height: H + 12, justifyContent: 'center' }}>
        <Animated.View style={[styles.shadow, cloth]}>
          <Frame w={W} h={H} />
        </Animated.View>

        {/* The rolled cloth at both edges while it opens */}
        <Animated.View style={[styles.roll, { left: W / 2 - 10, height: H + 12 }, leftRoll]}>
          <View style={[styles.rollLine, { height: H - 4 }]} />
        </Animated.View>
        <Animated.View style={[styles.roll, { left: W / 2 - 10, height: H + 12 }, rightRoll]}>
          <View style={[styles.rollLine, { height: H - 4 }]} />
        </Animated.View>

        <Animated.View style={[styles.nameBox, { paddingHorizontal: W * 0.2 }, title]} pointerEvents="none">
          <Text style={[styles.name, { fontSize: Math.round(W * 0.125) }]} numberOfLines={1} adjustsFontSizeToFit>
            Dastarkhawan
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

// ── The drawing ─────────────────────────────────────────────────────────────────────────────
// Modelled on a Persian illumination frame (the user's picture): a thin gold rule, a pale border
// band with a winding vine and little flowers, then a big cusped (scalloped) arch panel with a
// thick turquoise band full of flowers, and a pale centre for the name. Turned on its side, so
// the pointed arches face left and right.

const TURQ = '#2F8C8A'; // the band of the arch panel
const TURQ_DEEP = '#1F6766';
const BLUE = '#3C6E9E';
const ORANGE = '#D9874A';
const PINK = '#D99A93';
const WHITE = '#FFFDF8';

type Pt = { x: number; y: number };
type Seg = { a: Pt; c1?: Pt; c2?: Pt; b: Pt };

const lerp = (p: Pt, q: Pt, t: number) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
function bez(s: Seg, t: number): Pt {
  if (!s.c1 || !s.c2) return lerp(s.a, s.b, t);
  const u = 1 - t;
  return {
    x: u * u * u * s.a.x + 3 * u * u * t * s.c1.x + 3 * u * t * t * s.c2.x + t * t * t * s.b.x,
    y: u * u * u * s.a.y + 3 * u * u * t * s.c1.y + 3 * u * t * t * s.c2.y + t * t * t * s.b.y,
  };
}

/** The arch panel's outline, lying sideways: straight top and bottom, pointed ogee ends. */
function archSegs(w: number, h: number, inset: number): Seg[] {
  const L = 30 + inset;
  const R = w - 30 - inset;
  const T = 30 + inset;
  const B = h - 30 - inset;
  const mid = h / 2;
  const half = mid - T;
  const s = (B - T) * 0.5; // how far in from the tip the curve starts
  return [
    { a: { x: L + s, y: T }, b: { x: R - s, y: T } },
    {
      a: { x: R - s, y: T },
      c1: { x: R - s * 0.3, y: T },
      c2: { x: R - s * 0.05, y: mid - half * 0.45 },
      b: { x: R, y: mid },
    },
    {
      a: { x: R, y: mid },
      c1: { x: R - s * 0.05, y: mid + half * 0.45 },
      c2: { x: R - s * 0.3, y: B },
      b: { x: R - s, y: B },
    },
    { a: { x: R - s, y: B }, b: { x: L + s, y: B } },
    {
      a: { x: L + s, y: B },
      c1: { x: L + s * 0.3, y: B },
      c2: { x: L + s * 0.05, y: mid + half * 0.45 },
      b: { x: L, y: mid },
    },
    {
      a: { x: L, y: mid },
      c1: { x: L + s * 0.05, y: mid - half * 0.45 },
      c2: { x: L + s * 0.3, y: T },
      b: { x: L + s, y: T },
    },
  ];
}

/** Points about `gap` apart all the way round the outline (clockwise). */
function walk(segs: Seg[], gap: number): Pt[] {
  const out: Pt[] = [];
  for (const s of segs) {
    // Rough length of this piece.
    let len = 0;
    let prev = s.a;
    for (let i = 1; i <= 20; i++) {
      const p = bez(s, i / 20);
      len += Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
    }
    const n = Math.max(1, Math.round(len / gap));
    for (let i = 0; i < n; i++) out.push(bez(s, i / n));
  }
  return out;
}

/** A closed outline of little arcs between the points: the scalloped (cusped) edge. */
function scallop(pts: Pt[]) {
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i <= pts.length; i++) {
    const p = pts[i % pts.length];
    const q = pts[i - 1];
    const r = (Math.hypot(p.x - q.x, p.y - q.y) / 2) * 1.08;
    d += ` A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }
  return d + ' Z';
}

/**
 * Collects little round shapes by colour, so hundreds of petals become a handful of paths
 * (much lighter to draw than one circle each). `back` is drawn before `front` (petals, then hearts).
 */
function makeDots() {
  const back: Record<string, string> = {};
  const front: Record<string, string> = {};
  const add = (layer: Record<string, string>, c: string, x: number, y: number, r: number) => {
    layer[c] =
      (layer[c] ?? '') +
      `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`;
  };
  return {
    dot: (c: string, x: number, y: number, r: number) => add(front, c, x, y, r),
    /** A five-petal flower. */
    flower: (x: number, y: number, r: number, petal: string, heart: string) => {
      for (let a = 0; a < 360; a += 72) {
        const t = ((a - 90) * Math.PI) / 180;
        add(back, petal, x + r * Math.cos(t), y + r * Math.sin(t), r * 0.72);
      }
      add(front, heart, x, y, r * 0.5);
    },
    render: (key: string) => (
      <G key={key}>
        {Object.entries(back).map(([c, d]) => (
          <Path key={`b${c}`} d={d} fill={c} />
        ))}
        {Object.entries(front).map(([c, d]) => (
          <Path key={`f${c}`} d={d} fill={c} />
        ))}
      </G>
    ),
  };
}

/** A leaf pointing at `angle` degrees. */
function Leaf({
  x,
  y,
  angle,
  size = 6,
  color = TURQ,
}: {
  x: number;
  y: number;
  angle: number;
  size?: number;
  color?: string;
}) {
  return <Ellipse cx={x} cy={y} rx={size} ry={size * 0.4} fill={color} transform={`rotate(${angle} ${x} ${y})`} />;
}

/** A spray in a corner of the cloth: curling stems with leaves and flowers in several colours. */
function Spray({ x, y, fx, fy }: { x: number; y: number; fx: number; fy: number }) {
  const P = (dx: number, dy: number) => ({ x: x + dx * fx, y: y + dy * fy });
  const a = P(0, 0);
  const b = P(26, 6);
  const c = P(8, 26);
  const k = fx * fy;
  const dots = makeDots();
  dots.flower(a.x, a.y, 5, ORANGE, GOLD);
  dots.dot(WHITE, a.x, a.y, 1.4);
  dots.flower(b.x, b.y, 3.2, BLUE, WHITE);
  dots.flower(c.x, c.y, 3.2, PINK, GOLD);
  dots.flower(P(15, 15).x, P(15, 15).y, 2.3, TURQ, GOLD);
  return (
    <G>
      <Path
        d={`M ${a.x} ${a.y} Q ${P(18, -2).x} ${P(18, -2).y} ${b.x} ${b.y} M ${a.x} ${a.y} Q ${P(-2, 16).x} ${P(-2, 16).y} ${c.x} ${c.y}`}
        stroke={TURQ_DEEP}
        strokeWidth={1}
        fill="none"
      />
      <Leaf x={P(13, 1).x} y={P(13, 1).y} angle={k * -20} size={5} />
      <Leaf x={P(1, 13).x} y={P(1, 13).y} angle={k * 75} size={5} />
      <Leaf x={P(19, 9).x} y={P(19, 9).y} angle={k * 35} size={4} color={TURQ_DEEP} />
      <Leaf x={P(9, 18).x} y={P(9, 18).y} angle={k * 55} size={4} color={TURQ_DEEP} />
      {dots.render('d')}
    </G>
  );
}

/** The printed design on the cloth. */
function Cloth({ w, h }: { w: number; h: number }) {
  const mid = h / 2;
  const o = 5; // outer gold rule
  const band = 13; // pale border band
  const panelBand = 15; // turquoise band of the arch panel

  // Border band: a winding vine with flowers along it, all round.
  const by = o + band / 2 + 0.5;
  const vine = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.round(len / 8);
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    let d = '';
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const wave = Math.sin(i * (Math.PI / 2)) * 2.6;
      d += `${i ? ' L' : ' M'} ${(x0 + (x1 - x0) * t + nx * wave).toFixed(1)} ${(y0 + (y1 - y0) * t + ny * wave).toFixed(1)}`;
    }
    return d;
  };
  const vines =
    vine(o + band, by, w - o - band, by) +
    vine(o + band, h - by, w - o - band, h - by) +
    vine(by, o + band, by, h - o - band) +
    vine(w - by, o + band, w - by, h - o - band);

  const border = makeDots();
  const colours = [ORANGE, BLUE, PINK, TURQ];
  let k = 0;
  for (let x = o + band + 4; x <= w - o - band - 4; x += 16) {
    border.flower(x, by, 2.3, colours[k++ % 4], GOLD);
    border.flower(x, h - by, 2.3, colours[k++ % 4], GOLD);
  }
  for (let y = o + band + 16; y <= h - o - band - 12; y += 16) {
    border.flower(by, y, 2.3, colours[k++ % 4], GOLD);
    border.flower(w - by, y, 2.3, colours[k++ % 4], GOLD);
  }

  // Arch panel: outer scalloped edge, inner scalloped edge, flowers along the middle of the band.
  const outer = scallop(walk(archSegs(w, h, 0), 11));
  const inner = scallop(walk(archSegs(w, h, panelBand), 9));
  const dotted = scallop(walk(archSegs(w, h, panelBand + 5), 9));
  const inBand = makeDots();
  walk(archSegs(w, h, panelBand / 2 + 0.5), 13).forEach((p, i) => {
    if (i % 2) inBand.flower(p.x, p.y, 2.4, i % 4 === 1 ? ORANGE : PINK, GOLD);
    else {
      inBand.dot(WHITE, p.x, p.y, 2.3);
      inBand.dot(BLUE, p.x, p.y, 1);
    }
  });

  // Finials on the arch tips and little crowns along the long sides.
  const L = 30;
  const R = w - 30;
  const crowns = makeDots();
  crowns.flower(L - 1, mid, 3.6, ORANGE, GOLD);
  crowns.flower(R + 1, mid, 3.6, ORANGE, GOLD);
  [w / 2 - 50, w / 2, w / 2 + 50].forEach((x) => {
    crowns.flower(x, o + band + 6, 2.6, BLUE, GOLD);
    crowns.flower(x, h - o - band - 6, 2.6, BLUE, GOLD);
  });

  return (
    <G>
      {/* Cloth, gold rules, pale border band with its vine and flowers */}
      <Rect x={0} y={0} width={w} height={h} fill={CREAM} />
      <Rect x={o} y={o} width={w - o * 2} height={h - o * 2} fill={MINT} stroke={GOLD} strokeWidth={1.3} />
      <Rect
        x={o + band}
        y={o + band}
        width={w - (o + band) * 2}
        height={h - (o + band) * 2}
        fill={CREAM}
        stroke={GOLD}
        strokeWidth={1.3}
      />
      <Path d={vines} stroke={TURQ} strokeWidth={0.9} fill="none" />
      {border.render('border')}

      {/* Corner sprays between the border and the arch */}
      <Spray x={o + band + 9} y={o + band + 9} fx={1} fy={1} />
      <Spray x={w - o - band - 9} y={o + band + 9} fx={-1} fy={1} />
      <Spray x={o + band + 9} y={h - o - band - 9} fx={1} fy={-1} />
      <Spray x={w - o - band - 9} y={h - o - band - 9} fx={-1} fy={-1} />

      {/* The arch panel: turquoise band with gold edges, scalloped on both sides */}
      <Path d={outer} fill={TURQ} stroke={GOLD} strokeWidth={1.4} />
      <Path d={inner} fill={WHITE} stroke={GOLD} strokeWidth={1.4} />
      {inBand.render('band')}
      <Path d={dotted} fill="none" stroke={GOLD} strokeWidth={0.8} strokeDasharray="1.5 2.5" />

      <Leaf x={L - 6} y={mid} angle={0} size={6} color={TURQ_DEEP} />
      <Leaf x={R + 6} y={mid} angle={0} size={6} color={TURQ_DEEP} />
      {crowns.render('crowns')}
    </G>
  );
}

const FRINGE = 11; // threads hanging off the short ends

/** Same "random" number every time for the same i (so the threads don't jump between renders). */
const jitter = (i: number) => {
  const v = Math.sin(i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * The whole dastarkhwan: the printed cloth with a fine woven texture, soft shading towards the
 * edges, faint fold lines (it has been folded and kept), and loose threads on the left and right.
 */
function Frame({ w, h }: { w: number; h: number }) {
  const cw = w - FRINGE * 2;

  // Fringe: one path per colour, a thread every ~2 px with slightly different lengths and tilt.
  let light = '';
  let dark = '';
  let knots = '';
  let n = 0;
  for (let y = 3; y <= h - 3; y += 2.1, n++) {
    const len = 6.5 + jitter(n) * 4;
    const tilt = (jitter(n + 99) - 0.5) * 2.2;
    const curl = (jitter(n + 7) - 0.5) * 1.6;
    const thread = (x0: number, dir: number) =>
      ` M ${x0} ${y.toFixed(1)} Q ${(x0 + dir * len * 0.5).toFixed(1)} ${(y + curl).toFixed(1)} ${(x0 + dir * len).toFixed(1)} ${(y + tilt).toFixed(1)}`;
    if (n % 3 === 2) dark += thread(FRINGE + 0.5, -1) + thread(w - FRINGE - 0.5, 1);
    else light += thread(FRINGE + 0.5, -1) + thread(w - FRINGE - 0.5, 1);
    // A little knot where every few threads are tied off at the edge.
    if (n % 4 === 0) {
      knots += ` M ${FRINGE - 1.2} ${y.toFixed(1)} h -1.6 M ${w - FRINGE + 1.2} ${y.toFixed(1)} h 1.6`;
    }
  }

  return (
    <Svg width={w} height={h}>
      <Defs>
        {/* Woven threads, very faint */}
        <Pattern id="weave" patternUnits="userSpaceOnUse" x={0} y={0} width={2} height={2}>
          <Path d="M0 0.5 H2" stroke="#6E5B3A" strokeWidth={0.3} strokeOpacity={0.07} />
          <Path d="M0.5 0 V2" stroke="#6E5B3A" strokeWidth={0.3} strokeOpacity={0.05} />
        </Pattern>
        {/* Darker towards the edges, like light falling on a cloth */}
        <LinearGradient id="edgeX" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#3B2E18" stopOpacity={0.16} />
          <Stop offset="0.07" stopColor="#3B2E18" stopOpacity={0} />
          <Stop offset="0.93" stopColor="#3B2E18" stopOpacity={0} />
          <Stop offset="1" stopColor="#3B2E18" stopOpacity={0.16} />
        </LinearGradient>
        <LinearGradient id="edgeY" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#3B2E18" stopOpacity={0.12} />
          <Stop offset="0.1" stopColor="#3B2E18" stopOpacity={0} />
          <Stop offset="0.85" stopColor="#3B2E18" stopOpacity={0} />
          <Stop offset="1" stopColor="#3B2E18" stopOpacity={0.18} />
        </LinearGradient>
        {/* A fold: a soft bright side and a soft dark side */}
        <LinearGradient id="foldV" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0.28} />
          <Stop offset="0.52" stopColor="#3B2E18" stopOpacity={0.13} />
          <Stop offset="1" stopColor="#3B2E18" stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id="foldH" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0.25} />
          <Stop offset="0.52" stopColor="#3B2E18" stopOpacity={0.12} />
          <Stop offset="1" stopColor="#3B2E18" stopOpacity={0} />
        </LinearGradient>
      </Defs>

      {/* Threads on the short ends */}
      <Path d={light} stroke="#E4D8BE" strokeWidth={0.9} strokeLinecap="round" fill="none" />
      <Path d={dark} stroke="#C9B994" strokeWidth={0.9} strokeLinecap="round" fill="none" />
      <Path d={knots} stroke="#B8A57D" strokeWidth={1.6} strokeLinecap="round" fill="none" />

      <G transform={`translate(${FRINGE}, 0)`}>
        {/* The print sits a little "in" the cloth rather than on top of it */}
        <G opacity={0.93}>
          <Cloth w={cw} h={h} />
        </G>
        <Rect x={0} y={0} width={cw} height={h} fill="url(#weave)" />
        <Rect x={0} y={0} width={cw} height={h} fill="url(#edgeX)" />
        <Rect x={0} y={0} width={cw} height={h} fill="url(#edgeY)" />
        {/* Fold lines: folded in three across, once along */}
        <Rect x={cw / 3 - 7} y={0} width={14} height={h} fill="url(#foldV)" />
        <Rect x={(cw * 2) / 3 - 7} y={0} width={14} height={h} fill="url(#foldV)" />
        <Rect x={0} y={h / 2 - 7} width={cw} height={14} fill="url(#foldH)" />
        {/* Hem stitching just inside the edge */}
        <Rect
          x={2.2}
          y={2.2}
          width={cw - 4.4}
          height={h - 4.4}
          fill="none"
          stroke="#B8A57D"
          strokeWidth={0.7}
          strokeDasharray="2.2 1.6"
        />
      </G>
    </Svg>
  );
}

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const styles = StyleSheet.create({
  page: { ...fill, zIndex: 100, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  shadow: {
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  roll: {
    position: 'absolute',
    top: 0,
    width: 20,
    borderRadius: 10,
    backgroundColor: '#E6DCC6',
    borderWidth: 1,
    borderColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rollLine: { width: 3, borderRadius: 2, backgroundColor: CREAM_LIGHT },
  nameBox: { ...fill, alignItems: 'center', justifyContent: 'center' },
  name: {
    fontFamily: Fonts.script,
    color: GREEN_DEEP,
    textAlign: 'center',
    alignSelf: 'stretch',
  },
});
