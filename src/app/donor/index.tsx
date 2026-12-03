import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { StatTiles } from '@/components/board';
import { Bundle } from '@/components/bundle';
import { Celebrate } from '@/components/celebrate';
import { CenterPopup } from '@/components/center-popup';
import { SearchBar } from '@/components/hub-search';
import { PrimaryButton } from '@/components/primary-button';
import { PullCord } from '@/components/pull-cord';
import { MenuButton } from '@/components/side-menu';
import { Screen } from '@/components/screen';
import { Bone } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { servingsHandedOver, useDonations, type ClaimRequest, type DonorPost } from '@/data/donations';
import { SIM_PHONE, smsGatewayOn } from '@/data/sms';
import { gatewaySms } from '@/data/sms-gateway';
import { useLanguage } from '@/i18n/language';
import { successFeel, tapFeel } from '@/lib/haptics';
import { notify } from '@/lib/notify';

/** How many bundles a column shows; older ones fade out below. */
const PER_COLUMN = 3;

type Item = { post: DonorPost; r: ClaimRequest };
type Popup = { kind: 'decide' | 'code'; item: Item } | { kind: 'live' } | null;

// Donor home, on one screen (user's layout, 2026-12-01): search NGOs → ride fund → three
// numbers → the board (New → Accepted → Handed over) → "Post extra food".
// Requests are wrapped bundles. A new request pops up in the middle of the screen; accept it
// and its bundle slides into Accepted; tap it there, type the family's code, and it slides
// into Handed over. Finished and expired food leaves the board by itself.
export default function DonorHomeScreen() {
  const { t, lang, text, row } = useLanguage();
  const { posts, loading, reload, accept, decline, complete, markSmsSent } = useDonations();
  const { user } = useAuth();
  const autoKm = user?.extras?.autoAcceptKm ?? 0;
  // People fed by the handover just confirmed: shows the celebration.
  const [celebrate, setCelebrate] = useState(0);
  const [now] = useState(() => Date.now());
  const [popup, setPopup] = useState<Popup>(null);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const fed = servingsHandedOver(posts);
  const livePosts = posts.filter((p) => p.remaining > 0 && p.expiresAt > now);
  const all: Item[] = posts.flatMap((post) => post.requests.map((r) => ({ post, r })));
  // New requests only while the food can still be given; accepted ones until handed over.
  const fresh = all.filter((x) => x.r.status === 'new' && x.post.expiresAt > now);
  const accepted = all.filter((x) => x.r.status === 'accepted');
  const done = all.filter((x) => x.r.status === 'done').reverse();
  const freshIds = fresh.map((x) => x.r.id).join();

  const close = () => {
    setPopup(null);
    setCode('');
    setWrong(false);
    setFailed(false);
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const open = (item: Item, kind: 'decide' | 'code') => {
    tapFeel();
    // The SMS demo phone and rider deliveries keep their full screen (simulator, rider status).
    if (item.r.phone === SIM_PHONE || (kind === 'code' && item.r.mode === 'delivery')) {
      router.push({ pathname: '/donor/[id]', params: { id: item.post.id } });
      return;
    }
    setPopup({ kind, item });
  };

  const onAccept = (item: Item) =>
    run(async () => {
      await accept(item.post.id, item.r.id);
      // SMS families get the address and code from the gateway phone.
      if (item.r.channel === 'sms' && smsGatewayOn) {
        if (await gatewaySms(item.r.id, 'accepted')) await markSmsSent(item.post.id, item.r.id, 'gateway');
      }
      successFeel();
      close();
    });

  const onDecline = (item: Item) =>
    run(async () => {
      await decline(item.post.id, item.r.id);
      if (item.r.channel === 'sms' && smsGatewayOn) await gatewaySms(item.r.id, 'declined');
      close();
    });

  const onConfirm = (item: Item) =>
    run(async () => {
      const ok = await complete(item.post.id, item.r.id, code);
      setWrong(!ok);
      if (ok) {
        successFeel();
        close();
        setCelebrate(item.r.servings);
      }
    });

  // A request that wasn't here before pops up in the middle of the screen.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = freshIds ? freshIds.split(',') : [];
    if (!seen.current) {
      seen.current = new Set(ids);
      return;
    }
    const known = seen.current;
    const arrivals = fresh.filter((x) => !known.has(x.r.id));
    ids.forEach((id) => known.add(id));
    // Auto-accept is on: requests from close enough (and with enough food left) are accepted
    // by themselves; only the rest pop up.
    let left = Object.fromEntries(posts.map((p) => [p.id, p.remaining]));
    const auto = arrivals.filter((x) => {
      const ok =
        autoKm > 0 &&
        x.r.km !== undefined &&
        x.r.km <= autoKm &&
        x.r.phone !== SIM_PHONE &&
        x.r.servings <= (left[x.post.id] ?? 0);
      if (ok) left = { ...left, [x.post.id]: left[x.post.id] - x.r.servings };
      return ok;
    });
    if (auto.length) {
      Promise.resolve().then(async () => {
        for (const x of auto) {
          await onAccept(x);
          notify(t('autoAcceptedTitle'), t('autoAcceptedBody', { dish: x.post.dish, km: x.r.km ?? 0 }));
        }
      });
    }
    const arrived = arrivals.find((x) => !auto.includes(x));
    if (arrived && !popup) {
      successFeel();
      setPopup({ kind: 'decide', item: arrived });
    }
    // Only when the set of new requests changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshIds]);

  const requestBundle = (x: Item, i: number, kind?: 'decide' | 'code') => (
    <Bundle
      key={x.r.id}
      title={x.post.dish}
      sub={`${x.r.servings} · ${x.r.area[lang]}`}
      badge={x.r.channel === 'sms' ? 'SMS' : x.r.mode === 'delivery' ? t('riderShort') : undefined}
      fade={1 - i * 0.28}
      onPress={kind ? () => open(x, kind) : undefined}
    />
  );
  // Food just posted (or still up) with nobody asking yet: it waits in New too.
  const postBundle = (p: DonorPost, i: number) => (
    <Bundle
      key={p.id}
      title={p.dish}
      sub={t('bundleWaiting', { n: p.remaining })}
      waiting
      fade={1 - i * 0.28}
      onPress={() => router.push({ pathname: '/donor/[id]', params: { id: p.id } })}
    />
  );
  const waitingPosts = livePosts.filter((p) => !fresh.some((x) => x.post.id === p.id));
  const column = (title: string, count: number, bundles: ReactNode[]) => (
    <View style={styles.column}>
      <View style={[styles.columnHead, row]}>
        <Text style={[styles.columnTitle, text]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.count}>{count}</Text>
      </View>
      {loading ? (
        // Still loading: grey boxes where the bundles will be.
        <>
          <Bone height={36} />
          <Bone height={36} />
        </>
      ) : bundles.length ? (
        bundles.slice(0, PER_COLUMN)
      ) : (
        <Text style={[styles.empty, text]}>—</Text>
      )}
    </View>
  );

  const item = popup && popup.kind !== 'live' ? popup.item : null;
  const tooMany = !!item && item.r.status === 'new' && item.r.servings > item.post.remaining;

  return (
    <Screen
      place
      back={false}
      right={<MenuButton />}
      onRefresh={reload}
      footer={<PrimaryButton label={t('postFood')} onPress={() => router.push('/donor/new')} />}>
      {/* 1. Search Food hubs (NGOs, langars): opens the full search page. */}
      <SearchBar kind="hubs" />

      {/* 2–3. Auto-accept (opens its own page) and the three numbers, with the dark-mode cord
          hanging beside them. The ride fund lives in the menu. */}
      <View style={[styles.topRow, row]}>
        <View style={styles.topLeft}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/auto-accept')}
            style={({ pressed }) => [styles.fund, row, pressed && { opacity: 0.85 }]}>
            <Ionicons name="flash" size={18} color={Colors.onDark} />
            <View style={styles.flex}>
              <Text style={[styles.fundTitle, text]}>{t('autoTitle')}</Text>
            </View>
            <Text style={styles.autoState}>{autoKm > 0 ? t('autoStateOn', { km: autoKm }) : t('autoStateOff')}</Text>
            <Ionicons name="chevron-forward" size={18} color={Colors.onDark} />
          </Pressable>
          {/* Tap the numbers: the food still up. */}
          <Pressable accessibilityRole="button" onPress={() => setPopup({ kind: 'live' })}>
            <StatTiles
              tiles={[
                { label: t('tileFed'), value: fed, strong: true },
                { label: t('tileLive'), value: livePosts.length },
                { label: t('tileRequests'), value: fresh.length },
              ]}
            />
          </Pressable>
        </View>
        <PullCord length={78} />
      </View>

      {/* 4. The board: wide columns, swipe sideways for the next one (auto-accept under it) */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.board}>
        {column(t('colNew'), fresh.length + waitingPosts.length, [
          ...fresh.map((x, i) => requestBundle(x, i, 'decide')),
          ...waitingPosts.map((p, i) => postBundle(p, fresh.length + i)),
        ])}
        {column(
          t('colAccepted'),
          accepted.length,
          accepted.map((x, i) => requestBundle(x, i, 'code')),
        )}
        {column(
          t('colHandedOver'),
          done.length,
          done.map((x, i) => requestBundle(x, i)),
        )}
      </ScrollView>

      {/* A request: accept or say no */}
      <CenterPopup
        visible={popup?.kind === 'decide'}
        icon="fast-food"
        title={item ? t('popRequestTitle', { dish: item.post.dish }) : ''}
        message={
          item
            ? `${t('popRequestBody', { n: item.r.servings, area: item.r.area[lang] })}${
                item.r.channel === 'sms' ? ` · ${t('viaSms')}` : ''
              }${item.r.mode === 'delivery' ? ` · ${t('popByRider')}` : ''}`
            : undefined
        }
        onClose={close}>
        {tooMany ? <Text style={[styles.error, text]}>{t('popTooMany')}</Text> : null}
        {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
        {item ? (
          <>
            <PrimaryButton label={t('accept')} loading={busy} disabled={tooMany} onPress={() => onAccept(item)} />
            <PrimaryButton label={t('decline')} variant="outline" disabled={busy} onPress={() => onDecline(item)} />
          </>
        ) : null}
      </CenterPopup>

      {/* Handing over: the family's 4-digit code */}
      <CenterPopup
        visible={popup?.kind === 'code'}
        icon="keypad"
        title={t('enterCode')}
        message={item ? `${item.post.dish} · ${item.r.servings} · ${item.r.area[lang]}` : undefined}
        onClose={close}>
        <TextField
          label={t('codeLabel')}
          value={code}
          onChangeText={(v) => {
            setCode(v.replace(/\D/g, '').slice(0, 4));
            setWrong(false);
          }}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="0000"
          ltr
          error={wrong ? t('wrongCode') : undefined}
        />
        {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
        {item?.r.code ? <Text style={[styles.hint, text]}>{t('demoCodeHint', { code: item.r.code })}</Text> : null}
        {item ? (
          <PrimaryButton
            label={t('confirmHandover')}
            loading={busy}
            disabled={code.length !== 4}
            onPress={() => onConfirm(item)}
          />
        ) : null}
      </CenterPopup>

      <Celebrate people={celebrate} onDone={() => setCelebrate(0)} />

      {/* Food still up */}
      <CenterPopup visible={popup?.kind === 'live'} icon="restaurant" title={t('livePostsTitle')} onClose={close}>
        {livePosts.length ? (
          livePosts.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              onPress={() => {
                close();
                router.push({ pathname: '/donor/[id]', params: { id: p.id } });
              }}
              style={[styles.liveRow, row]}>
              <Text style={[styles.liveDish, text]} numberOfLines={1}>
                {p.dish}
              </Text>
              <Text style={[styles.liveSub, text]}>
                {t('servingsLeftOf', { left: p.remaining, total: p.servings })}
              </Text>
            </Pressable>
          ))
        ) : (
          <Text style={[styles.hint, text]}>{t('donorEmpty')}</Text>
        )}
      </CenterPopup>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    flex: { flex: 1, gap: 1 },
    topRow: { alignItems: 'flex-start', gap: 4 },
    topLeft: { flex: 1, gap: 14 },
    fund: {
      alignItems: 'center',
      gap: 10,
      paddingVertical: 9,
      paddingHorizontal: 12,
      borderRadius: Radius.md,
      backgroundColor: Colors.primary,
    },
    autoState: { fontFamily: Fonts.bold, fontSize: 12, color: Colors.onDarkMuted },
    fundTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.onDark },
    board: { gap: 8, alignItems: 'flex-start', paddingRight: 4 },
    column: {
      width: 168,
      minHeight: 120,
      gap: 6,
      padding: 8,
      borderRadius: Radius.md,
      backgroundColor: Colors.accentSoft,
    },
    columnHead: { alignItems: 'center', justifyContent: 'space-between', gap: 4 },
    columnTitle: { flex: 1, fontFamily: Fonts.extrabold, fontSize: Type.body, color: Colors.ink },
    count: {
      minWidth: 18,
      textAlign: 'center',
      fontFamily: Fonts.extrabold,
      fontSize: 10,
      color: Colors.onDark,
      backgroundColor: Colors.primary,
      borderRadius: Radius.pill,
      paddingHorizontal: 5,
      overflow: 'hidden',
    },
    empty: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted, textAlign: 'center', marginTop: 20 },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger, textAlign: 'center' },
    hint: { fontFamily: Fonts.regular, fontSize: 11, color: Colors.muted, textAlign: 'center' },
    liveRow: {
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: Colors.line,
    },
    liveDish: { flex: 1, fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    liveSub: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
  }),
);
