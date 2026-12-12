'use client';

import React, { useState } from 'react';
import { CheckCircle2, Clock, Globe, Lock, ShieldCheck, UserCheck, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { ApiError, apiClient } from '@/lib/apiClient';
import type {
  ChangeOrderDecision,
  ChangeOrderPayload,
  ClarityLanguage,
  ClarityLinkLoadResponse,
} from '@/types/brief';

const LANGS: { code: ClarityLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
];

const COPY: Record<
  ClarityLanguage,
  Record<
    | 'badge' | 'intro' | 'added' | 'cost' | 'timeline' | 'baseline' | 'none' | 'approve' | 'defer'
    | 'name' | 'role' | 'ack' | 'submit' | 'receiptTitle' | 'approvedMsg' | 'deferredMsg'
    | 'by' | 'at' | 'decision' | 'chooseDecision' | 'fillAll' | 'receiptNote',
    string
  >
> = {
  en: {
    badge: 'CHANGE-ORDER SIGN-OFF',
    intro: 'Please review this proposed addendum to your locked scope baseline.',
    added: 'Added deliverables',
    cost: 'Fee / cost change',
    timeline: 'Timeline shift',
    baseline: 'Original locked baseline',
    none: 'No change',
    approve: 'Approve Change Order',
    defer: 'Defer to Phase 2',
    name: 'Full Name *',
    role: 'Role / Decision-Maker *',
    ack: 'I confirm this reflects an aligned scope change (practical project alignment — not a formal legal contract).',
    submit: 'Sign & Lock Receipt',
    receiptTitle: 'Change-Order Receipt',
    approvedMsg: 'Approved — this addendum is now part of the agreed scope.',
    deferredMsg: 'Deferred to Phase 2 — the original baseline is unchanged.',
    by: 'Signed by',
    at: 'Recorded',
    decision: 'Decision',
    chooseDecision: 'Please choose Approve or Defer.',
    fillAll: 'Please enter your name, role, and check the alignment box.',
    receiptNote: 'This receipt is immutable and read-only.',
  },
  ta: {
    badge: 'மாற்ற ஆணை ஒப்புதல்',
    intro: 'உங்கள் உறுதிசெய்யப்பட்ட நோக்கத்திற்கான இந்த கூடுதல் முன்மொழிவை மதிப்பாய்வு செய்யவும்.',
    added: 'சேர்க்கப்பட்ட பணிகள்',
    cost: 'கட்டண மாற்றம்',
    timeline: 'காலக்கெடு மாற்றம்',
    baseline: 'அசல் உறுதிசெய்யப்பட்ட நோக்கம்',
    none: 'மாற்றம் இல்லை',
    approve: 'மாற்ற ஆணையை ஒப்புக்கொள்',
    defer: 'இரண்டாம் கட்டத்திற்கு ஒத்திவை',
    name: 'முழு பெயர் *',
    role: 'பொறுப்பு / முடிவெடுப்பவர் *',
    ack: 'இது ஒப்புக்கொள்ளப்பட்ட நோக்க மாற்றம் என்பதை உறுதிசெய்கிறேன் (சட்ட ஒப்பந்தம் அல்ல).',
    submit: 'கையொப்பமிட்டு பதிவு செய்',
    receiptTitle: 'மாற்ற ஆணை ரசீது',
    approvedMsg: 'ஒப்புக்கொள்ளப்பட்டது — இந்த கூடுதல் பணி இப்போது நோக்கத்தின் பகுதி.',
    deferredMsg: 'இரண்டாம் கட்டத்திற்கு ஒத்திவைக்கப்பட்டது — அசல் நோக்கம் மாறவில்லை.',
    by: 'கையொப்பமிட்டவர்',
    at: 'பதிவு நேரம்',
    decision: 'முடிவு',
    chooseDecision: 'ஒப்புக்கொள் அல்லது ஒத்திவை என்பதைத் தேர்ந்தெடுக்கவும்.',
    fillAll: 'பெயர், பொறுப்பை உள்ளிட்டு பெட்டியை சரிபார்க்கவும்.',
    receiptNote: 'இந்த ரசீது மாற்ற முடியாதது.',
  },
  hi: {
    badge: 'चेंज-ऑर्डर अनुमोदन',
    intro: 'कृपया आपके लॉक किए गए स्कोप में इस प्रस्तावित जोड़ की समीक्षा करें।',
    added: 'जोड़े गए डिलिवरेबल्स',
    cost: 'शुल्क / लागत में बदलाव',
    timeline: 'समयसीमा में बदलाव',
    baseline: 'मूल लॉक किया गया बेसलाइन',
    none: 'कोई बदलाव नहीं',
    approve: 'चेंज ऑर्डर स्वीकृत करें',
    defer: 'चरण 2 के लिए टालें',
    name: 'पूरा नाम *',
    role: 'भूमिका / निर्णयकर्ता *',
    ack: 'मैं पुष्टि करता/करती हूँ कि यह सहमत स्कोप परिवर्तन है (कानूनी अनुबंध नहीं)।',
    submit: 'हस्ताक्षर करें और रसीद लॉक करें',
    receiptTitle: 'चेंज-ऑर्डर रसीद',
    approvedMsg: 'स्वीकृत — यह जोड़ अब सहमत स्कोप का हिस्सा है।',
    deferredMsg: 'चरण 2 के लिए टाला गया — मूल बेसलाइन अपरिवर्तित है।',
    by: 'हस्ताक्षरकर्ता',
    at: 'दर्ज किया गया',
    decision: 'निर्णय',
    chooseDecision: 'कृपया स्वीकृत करें या टालें चुनें।',
    fillAll: 'कृपया नाम, भूमिका भरें और बॉक्स चेक करें।',
    receiptNote: 'यह रसीद अपरिवर्तनीय और केवल-पढ़ने योग्य है।',
  },
};

export function ChangeOrderSignOff({
  token,
  data,
  initialLang,
  onExpired,
}: {
  token: string;
  data: ClarityLinkLoadResponse;
  initialLang: ClarityLanguage;
  onExpired: () => void;
}) {
  const { showToast } = useToast();
  const [lang, setLang] = useState<ClarityLanguage>(initialLang);
  const co: ChangeOrderPayload = data.changeOrderPayload ?? {
    title: data.briefTitle,
    scopeItems: [],
    costDelta: '',
    timelineDelta: '',
  };
  const [decision, setDecision] = useState<ChangeOrderDecision | null>(null);
  const [signerName, setSignerName] = useState('');
  const [signerRole, setSignerRole] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    decision?: ChangeOrderDecision;
    signerName: string;
    signerRole: string;
    at: string;
    code?: string;
  } | null>(
    data.status === 'SUBMITTED'
      ? {
          signerName: data.signerName ?? '',
          signerRole: data.signerRole ?? '',
          at: data.submittedAt ?? new Date().toISOString(),
        }
      : null
  );

  const t = COPY[lang];
  const variant = co.translations?.[lang] ?? co;
  const title = variant.title || co.title;
  const added = variant.scopeItems?.length ? variant.scopeItems : co.scopeItems;
  const fee = variant.costDelta || co.costDelta;
  const timeline = variant.timelineDelta || co.timelineDelta;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decision) {
      showToast(t.chooseDecision, 'error');
      return;
    }
    if (!signerName.trim() || !signerRole.trim() || !acknowledged) {
      showToast(t.fillAll, 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await apiClient.submitClarityLink(token, {
        decision,
        answers: [],
        signerName: signerName.trim(),
        signerRole: signerRole.trim(),
        acknowledged: true,
      });
      setReceipt({
        decision: res.changeOrder?.decision ?? res.decision ?? decision,
        signerName: res.signerName ?? signerName.trim(),
        signerRole: res.signerRole ?? signerRole.trim(),
        at: res.submittedAt ?? new Date().toISOString(),
        code: res.changeOrder?.code ?? res.changeOrder?.id,
      });
      showToast(decision === 'approved' ? t.approvedMsg : t.deferredMsg, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) onExpired();
      else showToast(err instanceof Error ? err.message : 'Failed to submit.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const langToggle = (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[var(--text-muted)]">
        <Globe className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
        Language:
      </span>
      <div role="group" aria-label="Change-Order language" className="flex flex-wrap gap-1.5">
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            aria-pressed={lang === l.code}
            onClick={() => setLang(l.code)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              lang === l.code
                ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--brand)]'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );

  const header = (
    <header className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[var(--brand)]">
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        {t.badge}
      </span>
      <h1 className="mt-2 text-2xl font-bold leading-snug text-[var(--text-primary)]">
        {title}
      </h1>
      <p className="mt-1 text-xs text-[var(--text-muted)]">{data.briefTitle}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">{t.intro}</p>
      {langToggle}
    </header>
  );

  const addendum = (
    <Card title="Proposed Change-Order Addendum" className="space-y-4">
      <div>
        <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
          {t.added}
        </p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-[var(--text-primary)]">
          {added.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] p-3">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Wallet className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            {t.cost}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {fee || t.none}
          </p>
        </div>
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] p-3">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Clock className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            {t.timeline}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {timeline || t.none}
          </p>
        </div>
      </div>
      <div className="rounded-[10px] border border-dashed border-[var(--border)] p-3">
        <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
          <Lock className="h-3 w-3" aria-hidden="true" />
          {t.baseline}
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
          {data.briefTitle}
        </p>
      </div>
    </Card>
  );

  if (receipt) {
    return (
      <div className="space-y-5">
        {header}
        {addendum}
        <div className="rounded-[12px] border p-5 tier-confirmed">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold">{t.receiptTitle}</h2>
              <p className="mt-1 text-sm">
                {receipt.decision === 'deferred' ? t.deferredMsg : receipt.decision === 'approved' ? t.approvedMsg : t.receiptNote}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.at} {new Date(receipt.at).toLocaleString()}
                </span>
                {receipt.signerName ? (
                  <span className="inline-flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.by} {receipt.signerName}
                    {receipt.signerRole ? ` (${receipt.signerRole})` : ''}
                  </span>
                ) : null}
                {receipt.code ? <span>#{receipt.code}</span> : null}
              </div>
              <p className="mt-2 text-xs opacity-80">{t.receiptNote}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const input =
    'min-h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]';

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {header}
      {addendum}

      <div role="radiogroup" aria-label={t.decision} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(['approved', 'deferred'] as const).map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={decision === d}
            onClick={() => setDecision(d)}
            className={`min-h-[52px] rounded-[10px] border px-4 text-sm font-semibold transition-colors ${
              decision === d
                ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand)]'
            }`}
          >
            {d === 'approved' ? t.approve : t.defer}
          </button>
        ))}
      </div>

      <Card title="Sign-Off Attestation" className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">{t.name}</span>
            <input
              type="text"
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              placeholder="e.g., Maya Patel"
              className={input}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">{t.role}</span>
            <input
              type="text"
              value={signerRole}
              onChange={(e) => setSignerRole(e.target.value)}
              placeholder="e.g., Founder / Owner"
              className={input}
            />
          </label>
        </div>
        <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--brand)]"
          />
          <span>{t.ack}</span>
        </label>
      </Card>

      <Button
        type="submit"
        size="lg"
        isLoading={isSubmitting}
        leftIcon={<CheckCircle2 className="h-4 w-4" />}
        className="min-h-[46px] w-full"
      >
        {t.submit}
      </Button>
    </form>
  );
}
