import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { ProfileButton } from '@/components/profile-button';
import { RiderAvailable } from '@/components/rider-available';
import { Screen } from '@/components/screen';
import { Chip, Stepper, Tag, shared } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { distanceKm } from '@/data/food';
import { RIDER_JOBS, collectKey } from '@/data/jobs';
import { listOpenJobs, myOffers, offerFare, takeJob, type FareOffer, type OpenJob } from '@/data/jobs-remote';
import { useLanguage } from '@/i18n/language';
import { backendOn } from '@/lib/supabase';

const POLL_SECONDS = 5;

/** One job card, the same for demo jobs and real ones from the database. */
type JobCard = {
  id: string;
  donor: string;
  pickupArea: string;
  dropArea: string;
  dish: string;
  servings: number;
  tripKm?: number;
  fare: number;
  payer: OpenJob['payer'];
  pickupAddress?: string;
  dropAddress?: string;
};

// Rider home: delivery requests nearby, paid and volunteer.
// With the database these are real requests that a donor has accepted; otherwise demo jobs.
export default function RiderJobsScreen() {
  const { t, lang, text, row } = useLanguage();
  const { user } = useAuth();
  const [freeOnly, setFreeOnly] = useState(false);
  const [remote, setRemote] = useState<OpenJob[]>([]);
  const [loading, setLoading] = useState(backendOn);
  const [taking, setTaking] = useState<string>();
  const [message, setMessage] = useState<'taken' | 'network'>();
  // inDrive-style: the rider may name their own fare instead of the offered one.
  const [offers, setOffers] = useState<Record<string, FareOffer>>({});
  const [offerFor, setOfferFor] = useState<string>();
  const [offerValue, setOfferValue] = useState(0);
  const [sendingOffer, setSendingOffer] = useState(false);
  const opened = useRef(false);

  useEffect(() => {
    if (!backendOn) return;
    const load = () => {
      listOpenJobs()
        .then(setRemote)
        .catch(() => {})
        .finally(() => setLoading(false));
      myOffers()
        .then((all) => {
          setOffers(Object.fromEntries(all.map((o) => [o.requestId, o])));
          // The receiver or donor picked this rider's fare: the job is theirs now.
          const won = all.find((o) => o.status === 'accepted');
          if (won && !opened.current) {
            opened.current = true;
            router.push({ pathname: '/rider/[id]', params: { id: won.requestId } });
          }
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, POLL_SECONDS * 1000);
    return () => clearInterval(timer);
  }, []);

  const cards: JobCard[] = backendOn
    ? remote.map((j) => ({
        id: j.id,
        donor: j.donorName,
        pickupArea: j.pickupArea,
        dropArea: j.dropArea,
        dish: j.dish,
        servings: j.servings,
        tripKm: j.pickup && j.drop ? Math.round(distanceKm(j.pickup, j.drop) * 10) / 10 : undefined,
        fare: j.fare,
        payer: j.payer,
        pickupAddress: j.pickupAddress,
        dropAddress: j.dropAddress,
      }))
    : RIDER_JOBS.map((j) => ({
        id: j.id,
        donor: j.post.donor[lang],
        pickupArea: j.post.area[lang],
        dropArea: j.dropArea[lang],
        dish: j.post.dish[lang],
        servings: j.servings,
        tripKm: j.tripKm,
        fare: j.fare,
        payer: j.payer === 'chat' ? 'donor' : j.payer,
      }));
  // "Available now" switched off: on a break, no jobs shown.
  const onBreak = user?.extras?.available === false;
  const jobs = onBreak ? [] : cards.filter((j) => !freeOnly || j.fare === 0);

  const sendOffer = async (job: JobCard) => {
    setSendingOffer(true);
    setMessage(undefined);
    try {
      await offerFare(job.id, offerValue, user?.name ?? t('riderDefaultName'));
      setOffers((all) => ({
        ...all,
        [job.id]: { id: '', requestId: job.id, riderName: '', fare: offerValue, status: 'new' },
      }));
      setOfferFor(undefined);
    } catch {
      setMessage('network');
    } finally {
      setSendingOffer(false);
    }
  };

  const accept = async (job: JobCard) => {
    setMessage(undefined);
    if (!backendOn) {
      router.push({ pathname: '/rider/[id]', params: { id: job.id } });
      return;
    }
    setTaking(job.id);
    try {
      const ok = await takeJob(job.id, user?.name ?? t('riderDefaultName'));
      if (ok) router.push({ pathname: '/rider/[id]', params: { id: job.id } });
      else {
        setMessage('taken');
        setRemote((all) => all.filter((j) => j.id !== job.id));
      }
    } catch {
      setMessage('network');
    } finally {
      setTaking(undefined);
    }
  };

  return (
    // Home for rider accounts; donors volunteering arrive from their profile and get a back button.
    <Screen brand back={user?.role !== 'rider'} right={user?.role === 'rider' ? <ProfileButton /> : undefined}>
      <RiderAvailable />
      {onBreak ? <Text style={[styles.sub, text]}>{t('onBreak')}</Text> : null}
      <View style={[styles.chips, row]}>
        <Chip label={t('allJobs')} selected={!freeOnly} onPress={() => setFreeOnly(false)} />
        <Chip label={t('volunteerOnly')} selected={freeOnly} onPress={() => setFreeOnly(true)} />
      </View>
      <Text style={[styles.count, text]}>{t('jobsNearby', { n: jobs.length })}</Text>
      {message ? (
        <Text style={[styles.error, text]}>{message === 'taken' ? t('jobTaken') : t('errNetwork')}</Text>
      ) : null}

      {jobs.length === 0 && !loading && !onBreak ? <Text style={[styles.sub, text]}>{t('noJobs')}</Text> : null}

      {jobs.map((job) => {
        const volunteer = job.fare === 0;
        return (
          <View key={job.id} style={[shared.card, styles.job, volunteer && styles.jobVolunteer]}>
            <View style={[styles.route, row]}>
              <View style={styles.dots}>
                <Ionicons name="restaurant" size={16} color={Colors.ink} />
                <View style={styles.line} />
                <Ionicons name="home" size={16} color={Colors.ink} />
              </View>
              <View style={styles.routeText}>
                <Text style={[styles.kind, text]}>{t('jobPickup')}</Text>
                <Text style={[styles.title, text]}>{job.donor}</Text>
                <Text style={[styles.sub, text]}>{job.pickupAddress ?? job.pickupArea}</Text>
                <Text style={[styles.kind, text, styles.dropTitle]}>{t('jobDropoff')}</Text>
                <Text style={[styles.sub, text]}>{job.dropAddress ?? job.dropArea}</Text>
              </View>
            </View>
            <View style={[styles.tags, row]}>
              <Tag label={t('summary', { servings: job.servings, dish: job.dish })} tone="outline" />
              {job.tripKm != null ? <Tag label={t('tripKm', { km: job.tripKm })} tone="outline" /> : null}
              {volunteer ? (
                <Tag label={t('volunteerJob')} tone="green" />
              ) : (
                <Tag label={`${t('rs', { n: job.fare })} · ${t(collectKey(job.payer))}`} />
              )}
            </View>
            {offers[job.id]?.status === 'new' ? (
              <Text style={[styles.offerNote, text]}>{t('offerSent', { n: offers[job.id].fare })}</Text>
            ) : null}
            {offerFor === job.id ? (
              // Rider's own fare: change it with +/- and send.
              <View style={[styles.offerBox, row]}>
                <Stepper
                  value={offerValue}
                  minusLabel={t('fewer')}
                  plusLabel={t('more')}
                  onMinus={() => setOfferValue((v) => Math.max(0, v - 10))}
                  onPlus={() => setOfferValue((v) => Math.min(5000, v + 10))}
                />
                <View style={styles.flex1}>
                  <PrimaryButton
                    label={t('sendOffer', { n: offerValue })}
                    loading={sendingOffer}
                    onPress={() => sendOffer(job)}
                  />
                </View>
              </View>
            ) : null}
            <PrimaryButton
              label={volunteer ? t('acceptVolunteer') : t('acceptJob', { n: job.fare })}
              loading={taking === job.id}
              disabled={!!taking && taking !== job.id}
              onPress={() => accept(job)}
            />
            {backendOn && offerFor !== job.id ? (
              <PrimaryButton
                label={offers[job.id] ? t('changeOffer') : t('offerOwnFare')}
                variant="outline"
                onPress={() => {
                  setOfferFor(job.id);
                  setOfferValue(offers[job.id]?.fare ?? job.fare);
                }}
              />
            ) : null}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    chips: { gap: 8, flexWrap: 'wrap' },
    count: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    job: { gap: 12 },
    jobVolunteer: { borderColor: Colors.ink, borderWidth: 1.5, backgroundColor: Colors.accentSoft },
    route: { gap: 12 },
    dots: { alignItems: 'center', paddingTop: 2 },
    line: { width: 2, flex: 1, minHeight: 14, marginVertical: 4, borderRadius: 1, backgroundColor: Colors.line },
    routeText: { flex: 1, gap: 3 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    dropTitle: { marginTop: 8 },
    kind: { fontFamily: Fonts.bold, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', color: Colors.muted },
    tags: { gap: 6, flexWrap: 'wrap' },
    offerBox: { alignItems: 'center', gap: 10 },
    offerNote: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    flex1: { flex: 1 },
  }),
);
