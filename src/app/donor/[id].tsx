import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { Celebrate } from '@/components/celebrate';
import { PrimaryButton } from '@/components/primary-button';
import { DeletePost } from '@/components/delete-post';
import { DonorRiderOffers, PayerNote } from '@/components/donor-delivery';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useDonations, type ClaimRequest, type DonorPost } from '@/data/donations';
import { formatMinutes } from '@/data/food';
import { SIM_PHONE, claimSmsText, maskPhone, openSms, smsGatewayOn } from '@/data/sms';
import { gatewaySms } from '@/data/sms-gateway';
import { useSms } from '@/data/sms-sim';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

/** Demo: seconds before people nearby "ask" for the food. */
const REQUEST_DELAY_SECONDS = 4;

// One posted food: the requests coming in, accepting them, and confirming handover.
export default function DonorPostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, text, row } = useLanguage();
  const { user } = useAuth();
  const { posts, seedRequests } = useDonations();
  const post = posts.find((p) => p.id === id);

  const postId = post?.id;
  const waiting = !!post && post.requests.length === 0;
  const phone = user?.phone;
  useEffect(() => {
    if (!postId || !waiting) return;
    // Demo SMS request uses the logged-in user's own number, so a test SMS never reaches a stranger.
    const timer = setTimeout(() => seedRequests(postId, phone), REQUEST_DELAY_SECONDS * 1000);
    return () => clearTimeout(timer);
    // seedRequests is recreated on every render; the post id and waiting flag are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, waiting, phone]);

  if (!post) return <Redirect href="/donor" />;

  const fed = post.requests.filter((r) => r.status === 'done').reduce((s, r) => s + r.servings, 0);

  return (
    <Screen title={post.dish}>
      {fed > 0 ? (
        <View style={styles.impact}>
          <Ionicons name="heart" size={26} color={Colors.onDark} />
          <Text style={styles.impactTitle}>{t('impactTitle', { n: fed })}</Text>
          <Text style={styles.impactSub}>{t('impactSub')}</Text>
        </View>
      ) : (
        <View style={[styles.live, row]}>
          <View style={styles.dot} />
          <Text style={[styles.liveText, text]}>{t('postLive')}</Text>
        </View>
      )}

      <View style={[shared.card, styles.summary, row]}>
        {post.photoUri ? (
          <Image source={{ uri: post.photoUri }} style={styles.thumb} contentFit="cover" />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Ionicons name={post.veg ? 'leaf' : 'restaurant'} size={20} color={Colors.ink} />
          </View>
        )}
        <View style={styles.summaryBody}>
          <Text style={[styles.title, text]}>{post.dish}</Text>
          <Text style={[styles.sub, text]}>{t('servingsLeftOf', { left: post.remaining, total: post.servings })}</Text>
          <Text style={[styles.sub, text]}>
            {post.area} · {t('left', { t: formatMinutes(post.minutesLeft, lang) })}
          </Text>
        </View>
      </View>

      <Text style={[styles.section, text]}>{t('requestsTitle')}</Text>
      {post.requests.length === 0 ? (
        <View style={[shared.card, styles.waiting, row]}>
          <ActivityIndicator color={Colors.ink} />
          <Text style={[styles.sub, text]}>{t('waitingRequests')}</Text>
        </View>
      ) : (
        post.requests.map((r) => <RequestCard key={r.id} post={post} request={r} />)
      )}
      {post.remaining > 0 && post.minutesLeft > 0 ? (
        // Nobody nearby asking? Send it to an NGO / langar instead of wasting it.
        <PrimaryButton
          label={t('sendToSpot')}
          variant="outline"
          onPress={() => router.push({ pathname: '/spots', params: { post: post.id } })}
        />
      ) : null}
      <DeletePost post={post} />
    </Screen>
  );
}

function RequestCard({ post, request }: { post: DonorPost; request: ClaimRequest }) {
  const { t, lang, text, row } = useLanguage();
  const { accept, decline, markSmsSent, complete, smsCode } = useDonations();
  const { takeFree, receive } = useSms();
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [celebrate, setCelebrate] = useState(0);
  const sms = request.channel === 'sms';
  // Delivery: a rider collects and checks the family's code, so the donor only follows along.
  const delivery = request.mode === 'delivery';
  const riderStatus: Record<NonNullable<ClaimRequest['stage']>, StringKey> = {
    open: 'riderLooking',
    assigned: 'riderComing',
    picked: 'riderPicked',
    arrived: 'riderArrived',
  };
  // The SMS demo's pretend phone: deliver inside the app instead of opening the SMS app.
  const toSimulator = request.phone === SIM_PHONE;
  const tooMany = request.status === 'new' && request.servings > post.remaining;

  // With the database the code is secret, so it is fetched only when an SMS must carry it.
  const smsText = async () =>
    claimSmsText({
      dish: post.dish,
      servings: request.servings,
      address: post.address,
      area: post.area,
      code: request.code || (await smsCode(post.id, request.id)),
      minutesLeft: post.minutesLeft,
    });

  /** Runs a database action, showing a spinner and a "try again" message if it fails. */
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

  const onAccept = () =>
    run(async () => {
      await accept(post.id, request.id);
      // Real gateway phone: it texts the address and code. If that fails, the donor's
      // "Send SMS" button below still works.
      if (sms && smsGatewayOn && !toSimulator) {
        setSending(true);
        try {
          if (await gatewaySms(request.id, 'accepted')) await markSmsSent(post.id, request.id, 'gateway');
        } finally {
          setSending(false);
        }
        return;
      }
      // Demo: Dastarkhawan's free SMS bundle goes first; when it's used up the donor sends it.
      if (sms && takeFree()) {
        await markSmsSent(post.id, request.id, 'gateway');
        if (toSimulator) receive(await smsText(), 'gateway');
      }
    });

  const sendSms = () =>
    run(async () => {
      const body = await smsText();
      if (toSimulator) receive(body, 'donor');
      else openSms(request.phone, body).catch(() => {});
      await markSmsSent(post.id, request.id, 'donor');
    });

  const confirm = () =>
    run(async () => {
      const ok = await complete(post.id, request.id, code);
      setWrong(!ok);
      if (ok) setCelebrate(request.servings);
    });

  return (
    <View style={[shared.card, styles.request, request.status === 'declined' && { opacity: 0.6 }]}>
      <View style={[styles.reqHead, row]}>
        <View style={[styles.reqIcon, sms && { backgroundColor: Colors.primary }]}>
          <Ionicons
            name={sms ? 'chatbox-ellipses' : 'phone-portrait-outline'}
            size={18}
            color={sms ? Colors.onDark : Colors.ink}
          />
        </View>
        <View style={styles.reqBody}>
          <Text style={[styles.title, text]}>
            {request.channel === 'spot'
              ? t('spotRequest', { name: request.area[lang] })
              : t('familyIn', { area: request.area[lang] })}
          </Text>
          <Text style={[styles.sub, text]}>
            {t(delivery ? 'wantsDelivery' : 'wantsServings', { n: request.servings })}
          </Text>
          <View style={[styles.tags, row]}>
            <Tag label={sms ? t('viaSms') : t('viaApp')} tone={sms ? 'green' : 'outline'} />
            {sms && request.phone ? <Tag label={maskPhone(request.phone)} tone="outline" /> : null}
            {request.status === 'done' ? <Tag label={t('handedOver')} tone="green" /> : null}
            {request.status === 'declined' ? <Tag label={t('declined')} /> : null}
          </View>
        </View>
      </View>

      {delivery && (request.status === 'new' || request.stage === 'open') ? <PayerNote request={request} /> : null}

      {request.status === 'new' ? (
        <View style={[styles.actions, row]}>
          <View style={styles.flex}>
            <PrimaryButton label={t('accept')} disabled={tooMany} loading={busy} onPress={onAccept} />
          </View>
          <View style={styles.flex}>
            <PrimaryButton
              label={t('decline')}
              variant="outline"
              disabled={busy}
              onPress={() =>
                run(async () => {
                  await decline(post.id, request.id);
                  // Let the family know by SMS, so they can look for other food.
                  if (sms && smsGatewayOn && !toSimulator) await gatewaySms(request.id, 'declined');
                })
              }
            />
          </View>
        </View>
      ) : null}

      {request.status === 'accepted' && delivery ? (
        <View style={[styles.riderBox, row]}>
          <Ionicons name="bicycle" size={18} color={Colors.ink} />
          <Text style={[styles.note, styles.flex, text]}>
            {t(riderStatus[request.stage ?? 'open'], { name: request.riderName ?? '' })}
          </Text>
        </View>
      ) : null}
      {request.status === 'accepted' && delivery && request.stage === 'open' ? (
        <DonorRiderOffers requestId={request.id} />
      ) : null}

      {request.status === 'accepted' && !delivery ? (
        <View style={styles.accepted}>
          {sms ? (
            request.sentBy === 'gateway' || sending ? (
              <Text style={[styles.note, text]}>{t(sending ? 'smsSending' : 'smsAuto')}</Text>
            ) : (
              <>
                <Text style={[styles.note, text]}>
                  {request.smsSent ? (toSimulator ? t('smsDelivered') : t('smsOpened')) : t('smsByYou')}
                </Text>
                <PrimaryButton
                  label={t('sendSms')}
                  variant={request.smsSent ? 'outline' : 'solid'}
                  disabled={busy}
                  onPress={sendSms}
                />
              </>
            )
          ) : null}
          <TextField
            label={t('enterCode')}
            value={code}
            onChangeText={(v) => {
              setCode(v.replace(/\D/g, '').slice(0, 4));
              setWrong(false);
            }}
            keyboardType="number-pad"
            maxLength={4}
            ltr
            error={wrong ? t('wrongCode') : undefined}
          />
          {/* Demo mode only: with the database the donor never sees the code. */}
          {request.code ? <Text style={[styles.hint, text]}>{t('demoCodeHint', { code: request.code })}</Text> : null}
          <PrimaryButton label={t('confirmHandover')} disabled={code.length !== 4} loading={busy} onPress={confirm} />
        </View>
      ) : null}
      {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
      <Celebrate people={celebrate} onDone={() => setCelebrate(0)} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    live: {
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: Radius.md,
      backgroundColor: Colors.accentSoft,
    },
    dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#2E9E5B' },
    liveText: { flex: 1, fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    impact: {
      alignItems: 'center',
      gap: 6,
      paddingVertical: 18,
      paddingHorizontal: 16,
      borderRadius: Radius.md,
      backgroundColor: Colors.primary,
    },
    impactTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.onDark, textAlign: 'center' },
    impactSub: {
      fontFamily: Fonts.semibold,
      fontSize: Type.body,
      lineHeight: 18,
      color: Colors.onDarkMuted,
      textAlign: 'center',
    },
    summary: { alignItems: 'center', gap: 12 },
    thumb: { width: 60, height: 60, borderRadius: Radius.sm },
    thumbEmpty: { backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
    summaryBody: { flex: 1, gap: 3 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    section: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    waiting: { alignItems: 'center', gap: 10 },
    request: { gap: 12 },
    reqHead: { gap: 12, alignItems: 'flex-start' },
    reqIcon: {
      width: 40,
      height: 40,
      borderRadius: Radius.sm,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    reqBody: { flex: 1, gap: 4 },
    tags: { gap: 6, flexWrap: 'wrap' },
    actions: { gap: 10 },
    accepted: { gap: 10 },
    note: { fontFamily: Fonts.semibold, fontSize: Type.body, lineHeight: 18, color: Colors.ink },
    hint: { fontFamily: Fonts.regular, fontSize: 11, color: Colors.muted },
    riderBox: {
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderRadius: Radius.sm,
      backgroundColor: Colors.accentSoft,
    },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
