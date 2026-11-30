import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { Chip } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { payerKey } from '@/data/jobs';
import { requestFood, useFoodRequest, type Payer } from '@/data/request';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

type Msg = { id: number; mine: boolean; text: string };
type Ask = 'ask' | 'me' | 'split' | 'free';

/** Demo: the donor's reply to each kind of message, and the deal it makes (if any). */
const DONOR_REPLY: Record<Ask, { key: StringKey; deal?: Exclude<Payer, 'chat'> }> = {
  ask: { key: 'chatDonorYes', deal: 'donor' },
  me: { key: 'chatDonorOk', deal: 'me' },
  split: { key: 'chatDonorSplit', deal: 'split' },
  free: { key: 'chatDonorWhich' },
};
const QUICK: { ask: Exclude<Ask, 'free'>; key: StringKey }[] = [
  { ask: 'ask', key: 'chatAsk' },
  { ask: 'me', key: 'chatIPay' },
  { ask: 'split', key: 'chatSplit' },
];
const REPLY_SECONDS = 1.5;

// "Decide in chat": the receiver and donor agree who pays the rider, then find a rider.
export default function ChatScreen() {
  const { t, lang, text, row } = useLanguage();
  const { request, update } = useFoodRequest();
  const post = requestFood(request);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [deal, setDeal] = useState<Exclude<Payer, 'chat'>>();
  const [draft, setDraft] = useState('');
  const nextId = useRef(1);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!request || !post) return <Redirect href="/needy" />;

  const push = (mine: boolean, value: string) =>
    setMessages((all) => [...all, { id: nextId.current++, mine, text: value }]);

  const say = (value: string, ask: Ask) => {
    if (!value.trim() || typing) return;
    push(true, value.trim());
    setTyping(true);
    timer.current = setTimeout(() => {
      const reply = DONOR_REPLY[ask];
      push(false, t(reply.key));
      setTyping(false);
      if (reply.deal) setDeal(reply.deal);
    }, REPLY_SECONDS * 1000);
  };

  const findRider = () => {
    if (!deal) return;
    update({ payer: deal });
    router.push('/offers');
  };

  return (
    <Screen
      title={post.donor[lang]}
      footer={
        deal ? (
          <PrimaryButton label={t('findRider')} onPress={findRider} />
        ) : (
          <>
            <View style={[styles.quick, row]}>
              {QUICK.map((q) => (
                <Chip key={q.ask} label={t(q.key)} onPress={() => say(t(q.key), q.ask)} />
              ))}
            </View>
            <View style={[styles.compose, row]}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={t('chatPlaceholder')}
                placeholderTextColor={Colors.placeholder}
                accessibilityLabel={t('chatPlaceholder')}
                onSubmitEditing={() => {
                  say(draft, 'free');
                  setDraft('');
                }}
                style={[styles.input, text]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('smsSend')}
                disabled={!draft.trim()}
                onPress={() => {
                  say(draft, 'free');
                  setDraft('');
                }}
                style={[styles.send, !draft.trim() && { opacity: 0.5 }]}>
                <Ionicons name="send" size={16} color={Colors.onDark} />
              </Pressable>
            </View>
          </>
        )
      }>
      <Text style={[styles.privacy, text]}>{t('chatPrivacy')}</Text>

      <View style={[styles.bubble, styles.theirs]}>
        <Text style={[styles.msg, text]}>{t('chatHello', { dish: post.dish[lang] })}</Text>
      </View>
      {messages.map((m) => (
        <View key={m.id} style={[styles.bubble, m.mine ? styles.mine : styles.theirs]}>
          <Text style={[styles.msg, text, m.mine && { color: Colors.onDark }]}>{m.text}</Text>
        </View>
      ))}
      {typing ? <Text style={[styles.typing, text]}>{t('chatTyping')}</Text> : null}

      {deal ? (
        <View style={[styles.deal, row]}>
          <Ionicons name="checkmark-circle" size={20} color={Colors.onDark} />
          <Text style={[styles.dealText, text]}>{t('chatDeal', { payer: t(payerKey(deal)) })}</Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    privacy: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted, textAlign: 'center' },
    bubble: { maxWidth: '85%', borderRadius: Radius.md, paddingVertical: 9, paddingHorizontal: 12 },
    mine: { alignSelf: 'flex-end', backgroundColor: Colors.primary },
    theirs: { alignSelf: 'flex-start', backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.line },
    msg: { fontFamily: Fonts.semibold, fontSize: Type.body, lineHeight: 18, color: Colors.ink },
    typing: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted, fontStyle: 'italic' },
    deal: { alignItems: 'center', gap: 8, padding: 12, borderRadius: Radius.md, backgroundColor: Colors.primary },
    dealText: { flex: 1, fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.onDark },
    quick: { gap: 8, flexWrap: 'wrap' },
    compose: { gap: 8 },
    input: {
      flex: 1,
      height: 44,
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
      paddingHorizontal: 12,
      fontFamily: Fonts.semibold,
      fontSize: Type.body,
      color: Colors.ink,
    },
    send: {
      width: 44,
      height: 44,
      borderRadius: Radius.sm,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
