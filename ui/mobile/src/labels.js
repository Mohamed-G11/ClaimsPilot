// Labels for the shared vocabulary (claimspilot/schemas.py), FR and EN.
import { colors } from './theme';

const PART = {
  fr: {
    front_bumper: 'Pare-chocs avant',
    rear_bumper: 'Pare-chocs arrière',
    door: 'Portière',
    hood: 'Capot',
    trunk: 'Coffre',
    fender: 'Aile',
    headlight: 'Phare',
    taillight: 'Feu arrière',
    windshield: 'Pare-brise',
    side_mirror: 'Rétroviseur',
    wheel: 'Roue',
    other: 'Carrosserie',
  },
  en: {
    front_bumper: 'Front bumper',
    rear_bumper: 'Rear bumper',
    door: 'Door',
    hood: 'Hood',
    trunk: 'Trunk',
    fender: 'Fender',
    headlight: 'Headlight',
    taillight: 'Taillight',
    windshield: 'Windshield',
    side_mirror: 'Side mirror',
    wheel: 'Wheel',
    other: 'Bodywork',
  },
};

const TYPE = {
  fr: { scratch: 'Rayure', dent: 'Bosse', crack: 'Fissure', glass_shatter: 'Bris de glace' },
  en: { scratch: 'Scratch', dent: 'Dent', crack: 'Crack', glass_shatter: 'Glass shatter' },
};

const SEVERITY = {
  fr: { minor: 'Léger', moderate: 'Modéré', severe: 'Grave' },
  en: { minor: 'Minor', moderate: 'Moderate', severe: 'Severe' },
};

export const TYPE_ICON = {
  scratch: 'brush-outline',
  dent: 'hammer-outline',
  crack: 'flash-outline',
  glass_shatter: 'apps-outline',
};

export const LANGUAGE_NAME = { fr: 'Français', en: 'English', ar: 'العربية' };

const DECISION_STYLE = {
  approve: { color: colors.approve, soft: colors.approveSoft, icon: 'checkmark-circle' },
  reject: { color: colors.reject, soft: colors.rejectSoft, icon: 'close-circle' },
  human_review: { color: colors.review, soft: colors.reviewSoft, icon: 'hourglass' },
};

// t comes from useI18n(); unknown outcomes are shown as-is.
export function decisionMeta(outcome, t) {
  const style = DECISION_STYLE[outcome];
  if (!style) {
    const raw = String(outcome ?? '—');
    return { label: raw, short: raw, message: '', color: colors.muted, soft: '#EEF2F7', icon: 'help-circle' };
  }
  return {
    ...style,
    label: t(`dec.${outcome}`),
    short: t(`dec.${outcome}.short`),
    message: t(`dec.${outcome}.msg`),
  };
}

export const partLabel = (p, lang = 'fr') => PART[lang]?.[p] ?? p ?? '—';
export const typeLabel = (x, lang = 'fr') => TYPE[lang]?.[x] ?? x ?? '—';
export const severityLabel = (s, lang = 'fr') => SEVERITY[lang]?.[s] ?? s;

export function outcomeOf(analysis) {
  const d = analysis?.decision ?? {};
  return d.decision ?? d.outcome ?? d.status;
}

// The handler's decision (if any) overrides the agent's decision.
export function finalOutcome(item) {
  return item.review?.decision ?? outcomeOf(item.analysis);
}

export function claimTitle(item, lang = 'fr') {
  const damages = item.analysis?.vision?.damages ?? [];
  if (!damages.length) return lang === 'fr' ? 'Aucun dommage détecté' : 'No damage detected';
  const first = `${partLabel(damages[0].part, lang)} · ${typeLabel(damages[0].damage_type, lang)}`;
  return damages.length > 1 ? `${first} +${damages.length - 1}` : first;
}

// "AXA-TIERS" -> { insurer: "AXA", formula: "Responsabilité civile (tiers)" }
export function policyInfo(policyId = '', lang = 'fr') {
  const [insurer, ...rest] = policyId.split('-');
  const code = rest.join('-').toUpperCase();
  const names = {
    TIERS: { fr: 'Responsabilité civile (tiers)', en: 'Third-party liability' },
    TR: { fr: 'Tous risques', en: 'Comprehensive' },
  };
  return { insurer: insurer || policyId, formula: names[code]?.[lang] ?? (code || policyId) };
}

const MONTHS = {
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export function formatDate(iso, withTime = false, lang = 'fr') {
  const d = new Date(iso);
  const month = (MONTHS[lang] ?? MONTHS.fr)[d.getMonth()];
  const day = lang === 'en' ? `${month} ${d.getDate()}` : `${d.getDate()} ${month}`;
  if (!withTime) return day;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} · ${hh}:${mm}`;
}

export const percent = (x) => (typeof x === 'number' ? `${Math.round(x * 100)}%` : '—');

// The Decision agent writes its reasons in English (rules.summary()).
// In French mode, translate the known patterns and vocabulary; the rest is kept.
const REASON_FR = [
  [/^stub result used for: (.+?) \(agent unavailable, its result is not real\)/i, 'Résultat de secours pour : $1 (agent indisponible, résultat non réel)'],
  [/^vision: (\d+) damage\(s\)/i, 'Vision : $1 dommage(s)'],
  [/^vision: no damage/i, 'Vision : aucun dommage'],
  [/^text vs photos: /i, 'Texte vs photos : '],
  [/^policy: /i, 'Contrat : '],
  [/parts in text: /i, 'pièces citées : '],
  [/, severity /i, ', gravité '],
  [/covered=True/g, 'couvert'],
  [/covered=False/g, 'non couvert'],
  [/covered=None/g, 'couverture inconnue'],
  [/\binconsistent\b/gi, 'incohérent'],
  [/\bconsistent\b/gi, 'cohérent'],
  [/\buncertain\b/gi, 'incertain'],
];

export function translateReason(reason, lang = 'fr') {
  if (lang !== 'fr' || typeof reason !== 'string') return reason;
  let r = reason;
  for (const [pattern, replacement] of REASON_FR) r = r.replace(pattern, replacement);
  // part/type pairs, e.g. "taillight/crack"
  r = r.replace(/\b([a-z_]+)\/([a-z_]+)\b/g, (m, p, x) =>
    PART.fr[p] && TYPE.fr[x] ? `${PART.fr[p]}/${TYPE.fr[x]}` : m,
  );
  // list after "pièces citées : "
  r = r.replace(/(pièces citées : )([a-z_, ]+)/, (m, pre, list) =>
    pre + list.split(',').map((s) => PART.fr[s.trim()] ?? s.trim()).join(', '),
  );
  const GRAVITE = { minor: 'légère', moderate: 'modérée', severe: 'élevée' };
  r = r.replace(/gravité (minor|moderate|severe)/, (m, s) => `gravité ${GRAVITE[s]}`);
  // remaining snake_case part names
  r = r.replace(/\b(front_bumper|rear_bumper|side_mirror)\b/g, (m) => PART.fr[m]);
  return r;
}
