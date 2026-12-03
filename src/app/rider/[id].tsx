import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { CarSpinner } from '@/components/car-loader';

import { FoodMap } from '@/components/food-map';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { distanceKm, positionOf, type LatLng } from '@/data/food';
import { findJob, payerKey } from '@/data/jobs';
import { getJob, riderComplete, setJobStage, type OpenJob } from '@/data/jobs-remote';
import { useMyLocation } from '@/data/location';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

type Step = 'pickup' | 'drop' | 'code' | 'done';
const STEPS: { key: Step; label: StringKey }[] = [
  { key: 'pickup', label: 'step_pickup' },
  { key: 'drop', label: 'step_drop' },
  { key: 'code', label: 'step_code' },
];

function offset(from: LatLng, km: { east: number; north: number }): LatLng {
  return {
    latitude: from.latitude + km.north / 110.574,
    longitude: from.longitude + km.east / (111.32 * Math.cos((from.latitude * Math.PI) / 180)),
  };
}

const openMaps = (to: LatLng) =>
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${to.latitude},${to.longitude}`).catch(() => {});

/** Everything the screen needs, the same for a demo job and a real one. */
type JobView = {
  donor: string;
  pickupArea: string;
  /** Real jobs: the donor's exact address (only the rider who took the job gets it). */
  pickupAddress?: string;
  /** Real jobs: the family's address. */
  dropAddress?: string;
  pickup: LatLng;
  drop: LatLng;
  dropArea: string;
  dish: string;
  servings: number;
  tripKm: number;
  fare: number;
  payer: OpenJob['payer'];
  /** Demo only: the family's code, shown as a hint. */
  demoCode?: string;
};

// One accepted delivery: go to the donor → take it to the family → check their code.
// Demo jobs have ids like "job-biryani"; real ones are database ids.
export default function RiderJobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, text, row } = useLanguage();
  const { coords } = useMyLocation({ live: true });
  const demo = id?.startsWith('job-') ? findJob(id) : undefined;
  const isRemote = !!id && !demo;

  const [step, setStep] = useState<Step>('pickup');
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [remote, setRemote] = useState<Awaited<ReturnType<typeof getJob>>>();
  const [loading, setLoading] = useState(isRemote);

  // Real job: load the full details (and where the rider left off, if the app was closed).
  useEffect(() => {
    if (!isRemote || !id) return;
    getJob(id)
      .then((j) => {
        setRemote(j);
        if (j)
          setStep(
            j.status === 'done' ? 'done' : j.stage === 'arrived' ? 'code' : j.stage === 'picked' ? 'drop' : 'pickup',
          );
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [isRemote, id]);

  if (loading) {
    return (
      <Screen title={t('jobTitle')}>
        <View style={styles.loader}>
          <CarSpinner size={120} />
        </View>
      </Screen>
    );
  }

  let job: JobView | undefined;
  if (demo) {
    const pickup = positionOf(demo.post, coords);
    job = {
      donor: demo.post.donor[lang],
      pickupArea: demo.post.area[lang],
      pickup,
      drop: offset(pickup, demo.dropOffsetKm),
      dropArea: demo.dropArea[lang],
      dish: demo.post.dish[lang],
      servings: demo.servings,
      tripKm: demo.tripKm,
      fare: demo.fare,
      payer: demo.payer === 'chat' ? 'donor' : demo.payer,
      demoCode: demo.code,
    };
  } else if (remote) {
    // Missing GPS (the donor or family had location off): place points near the rider.
    const pickup = remote.pickup ?? offset(coords, { east: 0.4, north: 0.3 });
    const drop = remote.drop ?? offset(pickup, { east: -0.8, north: -0.6 });
    job = {
      donor: remote.donorName,
      pickupArea: remote.pickupArea,
      pickupAddress: remote.pickupAddress,
      dropAddress: remote.dropAddress,
      pickup,
      drop,
      dropArea: remote.dropArea,
      dish: remote.dish,
      servings: remote.servings,
      tripKm: Math.round(distanceKm(pickup, drop) * 10) / 10,
      fare: remote.fare,
      payer: remote.payer,
    };
  }

  if (!job) {
    return (
      <Screen>
        <Text style={[styles.sub, text]}>{failed ? t('errNetwork') : t('jobGone')}</Text>
      </Screen>
    );
  }

  const volunteer = job.fare === 0;
  const stepIndex = STEPS.findIndex((s) => s.key === step);

  /** Moves to the next step; for real jobs the database is updated first. */
  const advance = async (next: Step, action?: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      if (action) await action();
      setStep(next);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const ok = isRemote && id ? await riderComplete(id, code) : code === job.demoCode;
      if (ok) setStep('done');
      else setWrong(true); // shown under the code field
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done') {
    return (
      <Screen back={false} footer={<PrimaryButton label={t('backToJobs')} onPress={() => router.replace('/rider')} />}>
        <View style={styles.done}>
          <View style={styles.doneIcon}>
            <Ionicons name="checkmark" size={34} color={Colors.onDark} />
          </View>
          <Text style={styles.doneTitle}>{t('deliveredTitle')}</Text>
          <Text style={styles.doneSub}>
            {volunteer
              ? t('volunteerThanks', { n: job.servings })
              : t('earned', { n: job.fare, payer: t(payerKey(job.payer)) })}
          </Text>
        </View>
      </Screen>
    );
  }

  const target = step === 'pickup' ? job.pickup : job.drop;

  return (
    <Screen
      title={t('jobTitle')}
      footer={
        <>
          {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
          {step === 'pickup' ? (
            <PrimaryButton
              label={t('collected')}
              loading={busy}
              onPress={() => advance('drop', isRemote && id ? () => setJobStage(id, 'picked') : undefined)}
            />
          ) : step === 'drop' ? (
            <PrimaryButton
              label={t('arrived')}
              loading={busy}
              onPress={() => advance('code', isRemote && id ? () => setJobStage(id, 'arrived') : undefined)}
            />
          ) : (
            <PrimaryButton label={t('confirmHandover')} disabled={code.length !== 4} loading={busy} onPress={confirm} />
          )}
        </>
      }>
      <View style={styles.map}>
        <FoodMap
          center={target}
          spanKm={Math.max(2, job.tripKm * 2)}
          route={[job.pickup, job.drop]}
          rider={step === 'pickup' ? coords : step === 'drop' ? job.pickup : job.drop}
          pins={[{ id: 'pickup', coord: job.pickup, label: String(job.servings), highlight: step === 'pickup' }]}
        />
      </View>

      <View style={[styles.steps, row]}>
        {STEPS.map((s, i) => (
          <View key={s.key} style={styles.stepItem}>
            <View style={[styles.stepBar, i <= stepIndex && styles.stepBarOn]} />
            <Text style={[styles.stepText, text, i === stepIndex && styles.stepTextOn]} numberOfLines={2}>
              {t(s.label)}
            </Text>
          </View>
        ))}
      </View>

      {step === 'code' ? (
        <View style={[shared.card, styles.box]}>
          <Text style={[styles.note, text]}>{t('riderCodeNote')}</Text>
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
          {job.demoCode ? <Text style={[styles.hint, text]}>{t('demoCodeHint', { code: job.demoCode })}</Text> : null}
        </View>
      ) : (
        <View style={[shared.card, styles.box]}>
          <View style={[styles.placeRow, row]}>
            <View style={styles.placeIcon}>
              <Ionicons name={step === 'pickup' ? 'restaurant' : 'home'} size={18} color={Colors.ink} />
            </View>
            <View style={styles.placeText}>
              <Text style={[styles.title, text]}>
                {step === 'pickup' ? t('jobFrom', { donor: job.donor }) : t('jobTo', { area: job.dropArea })}
              </Text>
              {step === 'pickup' && job.pickupAddress ? (
                <Text style={[styles.title, text]}>{job.pickupAddress}</Text>
              ) : null}
              {step !== 'pickup' && job.dropAddress ? (
                <Text style={[styles.title, text]}>{job.dropAddress}</Text>
              ) : null}
              <Text style={[styles.sub, text]}>
                {step === 'pickup' ? job.pickupArea : t('summary', { servings: job.servings, dish: job.dish })}
              </Text>
            </View>
          </View>
          <PrimaryButton label={t('openMaps')} variant="outline" onPress={() => openMaps(target)} />
        </View>
      )}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    loader: { marginTop: 60 },
    map: { height: 220, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: Colors.accentSoft },
    steps: { gap: 8 },
    stepItem: { flex: 1, gap: 6 },
    stepBar: { height: 4, borderRadius: 2, backgroundColor: Colors.line },
    stepBarOn: { backgroundColor: Colors.primary },
    stepText: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
    stepTextOn: { fontFamily: Fonts.extrabold, color: Colors.ink },
    box: { gap: 12 },
    placeRow: { gap: 12, alignItems: 'center' },
    placeIcon: {
      width: 40,
      height: 40,
      borderRadius: Radius.sm,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    placeText: { flex: 1, gap: 3 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    note: { fontFamily: Fonts.semibold, fontSize: Type.body, lineHeight: 18, color: Colors.ink },
    hint: { fontFamily: Fonts.regular, fontSize: 11, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    done: { alignItems: 'center', gap: 12, paddingTop: 80, paddingHorizontal: 12 },
    doneIcon: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    doneTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink, textAlign: 'center' },
    doneSub: {
      fontFamily: Fonts.semibold,
      fontSize: Type.body,
      lineHeight: 18,
      color: Colors.muted,
      textAlign: 'center',
    },
  }),
);
