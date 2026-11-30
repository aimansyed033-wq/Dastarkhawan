import { createContext, useContext, useRef, useState, type ReactNode } from 'react';

import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

import { backendOn } from '@/lib/supabase';

import { checkClaim, getClaimCode } from './claims-remote';
import { useDonations } from './donations';
import { FALLBACK_LOCATION, nearbyFood, type FoodPost } from './food';
import { SIM_PHONE, claimSmsText } from './sms';

// DEMO — a pretend keypad phone inside the app, so judges can see the SMS flow without
// a real SMS gateway. The rules here are the real plan:
//  1. Someone texts their area ("KHANA <area>" works too).
//  2. While Dastarkhawan's free SMS bundle lasts, they get a list and reply with a number.
//  3. When the bundle is used up, nobody can send them a list, so the closest food is
//     picked for them and the donor sends the address + code from their own phone.

export type SmsMessage = {
  id: number;
  /** me = the keypad phone, app = Dastarkhawan's number, donor = the donor's phone, note = explanation for the viewer */
  from: 'me' | 'app' | 'donor' | 'note';
  text: string;
};

type Option = { post: FoodPost; own: boolean };

type SmsValue = {
  messages: SmsMessage[];
  freeLeft: number;
  setFreeLeft: (n: number) => void;
  send: (text: string) => void;
  clear: () => void;
  /** Uses one of Dastarkhawan's free SMS. Returns false when the bundle is used up. */
  takeFree: () => boolean;
  /** The donor's app sent this claim SMS to the simulator phone. */
  receive: (text: string, by: 'gateway' | 'donor') => void;
};

const SmsContext = createContext<SmsValue | null>(null);

const START_FREE_SMS = 3;
const DEFAULT_SERVINGS = 3;
const MAX_SERVINGS = 15;
/** Demo: seconds before a demo donor accepts. */
const DONOR_REPLY_SECONDS = 3;

const newCode = () => String(Math.floor(1000 + Math.random() * 9000));

const HELP_TEXT = 'Dastarkhawan: Khana chahiye? Apne ilaqay ka naam likhein. Jaise: Ichhra';

export function SmsProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const { posts, addSmsRequest } = useDonations();
  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [freeLeft, setFreeLeftState] = useState(START_FREE_SMS);
  // Refs so several replies in one go see the same, up-to-date count.
  const freeRef = useRef(START_FREE_SMS);
  const nextId = useRef(1);
  const pending = useRef<{ options: Option[]; servings: number; area: string } | null>(null);

  const push = (from: SmsMessage['from'], text: string) =>
    setMessages((all) => [...all, { id: nextId.current++, from, text }]);
  const note = (key: StringKey) => push('note', t(key));

  const setFreeLeft = (n: number) => {
    freeRef.current = n;
    setFreeLeftState(n);
  };
  const takeFree = () => {
    if (freeRef.current <= 0) return false;
    setFreeLeft(freeRef.current - 1);
    return true;
  };
  /** Reply from Dastarkhawan's number, if the bundle allows. */
  const reply = (text: string) => {
    if (!takeFree()) return false;
    push('app', text);
    return true;
  };

  /** Food for an area: posts in that area first, then the closest others. */
  const optionsFor = (area: string): Option[] => {
    const q = area.trim().toLowerCase();
    const mine = new Set(posts.map((p) => p.id));
    const items = nearbyFood(FALLBACK_LOCATION, 10).items.map(({ post }) => ({ post, own: mine.has(post.id) }));
    const inArea = (o: Option) =>
      !!q && (o.post.area.en.toLowerCase().includes(q) || q.includes(o.post.area.en.toLowerCase()));
    return [...items.filter(inArea), ...items.filter((o) => !inArea(o))];
  };

  const claim = (option: Option, wanted: number, area: string) => {
    const { post } = option;
    const servings = Math.max(1, Math.min(wanted, post.servings));
    if (backendOn && !option.own) {
      // Real donor on another phone: the request goes to their app. When they accept and the
      // SMS is sent (by Dastarkhawan's bundle or their phone), the address + code arrive here.
      addSmsRequest(post.id, { area: { en: area, ur: area }, servings, phone: SIM_PHONE })
        .then((reqId) => {
          note('smsNoteRealDonor');
          const timer = setInterval(async () => {
            try {
              const s = await checkClaim(reqId, post.id);
              if (s.status === 'declined') {
                clearInterval(timer);
                note('claimDeclined');
              } else if (s.status === 'accepted' && s.smsSent) {
                clearInterval(timer);
                const text = claimSmsText({
                  dish: post.dish.en,
                  servings,
                  address: s.address ?? '',
                  area: post.area.en,
                  code: await getClaimCode(reqId),
                  minutesLeft: post.minutesLeft,
                });
                push(s.sentBy === 'gateway' ? 'app' : 'donor', text);
                note(s.sentBy === 'gateway' ? 'smsNoteGateway' : 'smsNoteDonor');
              }
            } catch {
              // keep checking
            }
          }, 4000);
        })
        .catch(() => note('errNetwork'));
      return;
    }
    if (option.own) {
      // Food posted from this phone: the request shows up on the donor screen.
      addSmsRequest(post.id, { area: { en: area, ur: area }, servings, phone: SIM_PHONE })
        .then(() => note('smsNoteOwn'))
        .catch(() => note('errNetwork'));
      return;
    }
    const code = newCode();
    // Demo donor: accepts by itself after a moment.
    setTimeout(() => {
      const text = claimSmsText({
        dish: post.dish.en,
        servings,
        address: post.donor.en,
        area: post.area.en,
        code,
        minutesLeft: post.minutesLeft,
      });
      if (takeFree()) {
        push('app', text);
        note('smsNoteGateway');
      } else {
        push('donor', text);
        note('smsNoteDonor');
      }
    }, DONOR_REPLY_SECONDS * 1000);
  };

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    push('me', text);

    // Anything that isn't a number or MADAD/HELP is an area; a leading KHANA is skipped.
    const khana = /^(\d|madad\b|help\b)/i.test(text) ? null : /^(?:khana\b\s*)?(.*)$/i.exec(text);
    if (khana) {
      // Optional number at the end: "Ichhra 4" = 4 people.
      const m = /^(.*?)(?:\s+(\d{1,2}))?$/.exec(khana[1].trim());
      const area = (m?.[1] ?? '').trim();
      const servings = Math.min(MAX_SERVINGS, Number(m?.[2]) || DEFAULT_SERVINGS);
      const options = optionsFor(area).slice(0, 3);
      if (!options.length) {
        if (!reply('Dastarkhawan: Abhi qareeb koi khana nahi. Thori der baad dobara try karein.'))
          note('smsNoteNoReply');
        return;
      }
      const list = options
        .map((o, i) => `${i + 1}) ${o.post.dish.en} - ${o.post.servings} log - ${o.post.area.en}`)
        .join('\n');
      if (reply(`Dastarkhawan:\n${list}\nJo chahiye us ka number bhejein (jaise 1).`)) {
        pending.current = { options, servings, area: area || options[0].post.area.en };
      } else {
        // Bundle used up: nobody can send the list, so pick the closest food for them.
        pending.current = null;
        note('smsNoteAuto');
        claim(options[0], servings, area || options[0].post.area.en);
      }
      return;
    }

    if (/^\d$/.test(text) && pending.current) {
      const choice = pending.current.options[Number(text) - 1];
      if (choice) {
        const { servings, area } = pending.current;
        pending.current = null;
        reply('Dastarkhawan: Shukriya! Aap ki request donor ko bhej di. Pata aur code SMS mein aayega.');
        claim(choice, servings, area);
        return;
      }
    }

    if (!reply(HELP_TEXT)) note('smsNoteNoReply');
  };

  const value: SmsValue = {
    messages,
    freeLeft,
    setFreeLeft,
    send,
    clear: () => {
      pending.current = null;
      setMessages([]);
    },
    takeFree,
    receive: (text, by) => {
      push(by === 'gateway' ? 'app' : 'donor', text);
      note(by === 'gateway' ? 'smsNoteGateway' : 'smsNoteDonor');
    },
  };

  return <SmsContext.Provider value={value}>{children}</SmsContext.Provider>;
}

export function useSms() {
  const ctx = useContext(SmsContext);
  if (!ctx) throw new Error('useSms must be used inside SmsProvider');
  return ctx;
}
