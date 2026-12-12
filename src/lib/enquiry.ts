// Shared enquiry model + validation. Imported by the browser form AND by the
// Cloudflare Pages Function (functions/api/enquiry.ts), so the rules can never
// drift apart. The server always re-validates; client checks are for UX only.
//
// Two entry points:
//   normalise() — lenient: shapes form data for the UI (summary, mailto, live checks).
//   parse()     — strict: what the server trusts. Rejects unknown fields, wrong
//                 types and out-of-range values instead of clamping or truncating.

export const APARTMENT_SLUGS = ['one-bedroom-apartment', 'two-bedroom-apartment-3-adults', 'two-bedroom-apartment-4-adults'] as const;

export type EnquiryKind = 'booking' | 'contact';

export interface Enquiry {
  kind: EnquiryKind;
  locale: 'en' | 'ar';
  name: string;
  email: string;
  phone?: string;
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  childrenAges?: string;
  apartment?: string;
  message?: string;
  consent: boolean;
}

export type FieldError = 'name' | 'email' | 'phone' | 'checkIn' | 'checkOut' | 'adults' | 'children' | 'childrenAges' | 'apartment' | 'message' | 'consent';

/** Limits — mirrored by the form's maxlength/min/max attributes. */
export const LIMITS = {
  name: 120, email: 254, phone: 32, message: 2000, childrenAges: 60,
  adults: { min: 1, max: 12 }, children: { min: 0, max: 10 },
  maxNights: 90, maxDaysAhead: 730,
} as const;

/** Every field the form may send. Anything else is rejected by parse(). */
export const ALLOWED_FIELDS = new Set([
  'kind', 'locale', 'name', 'email', 'phone', 'checkIn', 'checkOut', 'adults', 'children', 'childrenAges',
  'apartment', 'message', 'consent',
  // transport / anti-abuse fields (not part of the enquiry itself)
  'startedAt', 'submissionId', 'cf-turnstile-response', 'sbo_hp', 'website',
  // analytics session ids, sent only when the visitor allowed analytics
  'analytics',
]);

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;
const PHONE = /^\+?[0-9 ()\-.]{6,24}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DIGITS = /^\d{1,3}$/;
// Names are plain text: no markup characters and no links (a common spam vector).
const NAME_FORBIDDEN = /[<>{}\\]|https?:|www\.|\.(com|net|org|ru|xyz)\b/i;
// C0 controls except tab/newline/CR, DEL, and the Unicode line/paragraph separators.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u2028\u2029]/g;

const clean = (s: string) => s.replace(CONTROL, '').trim();
const str = (v: unknown, max: number) => (typeof v === 'string' ? clean(v).slice(0, max) : '');
const int = (v: unknown, min: number, max: number) => {
  const n = typeof v === 'number' ? v : Number.parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : undefined;
};

/** True for a real calendar date in YYYY-MM-DD form (rejects 2026-02-31). */
export function isRealDate(s: string | undefined): s is string {
  if (!s || !DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Normalise untrusted input into an Enquiry for display (lenient; unknown fields are dropped). */
export function normalise(input: Record<string, unknown>): Enquiry {
  const kind: EnquiryKind = input.kind === 'contact' ? 'contact' : 'booking';
  const apartment = str(input.apartment, 64);
  return {
    kind,
    locale: input.locale === 'ar' ? 'ar' : 'en',
    name: str(input.name, LIMITS.name),
    email: str(input.email, LIMITS.email).toLowerCase(),
    phone: str(input.phone, LIMITS.phone) || undefined,
    checkIn: kind === 'booking' ? str(input.checkIn, 10) || undefined : undefined,
    checkOut: kind === 'booking' ? str(input.checkOut, 10) || undefined : undefined,
    adults: kind === 'booking' ? int(input.adults, 0, LIMITS.adults.max) : undefined,
    children: kind === 'booking' ? int(input.children, 0, LIMITS.children.max) ?? 0 : undefined,
    childrenAges: kind === 'booking' ? str(input.childrenAges, LIMITS.childrenAges).replace(/\s+/g, ' ') || undefined : undefined,
    apartment: kind === 'booking' && (APARTMENT_SLUGS as readonly string[]).includes(apartment) ? apartment : undefined,
    message: str(input.message, LIMITS.message) || undefined,
    consent: input.consent === true || input.consent === 'on' || input.consent === 'true',
  };
}

/** Validate a normalised enquiry. `today` is YYYY-MM-DD (server passes UTC−1 day of slack for time zones). */
export function validate(e: Enquiry, today: string): FieldError[] {
  const errors: FieldError[] = [];
  if (e.name.length < 2 || NAME_FORBIDDEN.test(e.name)) errors.push('name');
  if (!EMAIL.test(e.email)) errors.push('email');
  if (e.phone && !PHONE.test(e.phone)) errors.push('phone');
  if (e.kind === 'booking') {
    const latest = addDays(today, LIMITS.maxDaysAhead + 1);
    if (!isRealDate(e.checkIn) || e.checkIn < today || e.checkIn > latest) errors.push('checkIn');
    if (!isRealDate(e.checkOut) || (isRealDate(e.checkIn) && (e.checkOut <= e.checkIn || e.checkOut > addDays(e.checkIn, LIMITS.maxNights)))) errors.push('checkOut');
    if (!e.adults || e.adults < LIMITS.adults.min) errors.push('adults');
    if (e.children && !agesValid(e.childrenAges, e.children)) errors.push('childrenAges');
  }
  if (!e.consent) errors.push('consent');
  return errors;
}

/**
 * Strict server-side parse. Returns the enquiry plus every problem found:
 * `unexpected` lists unknown field names (the request should be rejected);
 * `errors` lists fields that are present but wrong — including values the
 * lenient normaliser would have silently clamped or cut short.
 */
export function parse(input: Record<string, unknown>, today: string): { enquiry: Enquiry; errors: FieldError[]; unexpected: string[] } {
  const unexpected = Object.keys(input).filter((k) => !ALLOWED_FIELDS.has(k));
  const enquiry = normalise(input);
  const errors = new Set<FieldError>(validate(enquiry, today));
  const tooLong = (k: keyof typeof LIMITS & string, field: FieldError) => {
    const v = input[k];
    if (v !== undefined && v !== null && typeof v !== 'string') errors.add(field);
    else if (typeof v === 'string' && clean(v).length > (LIMITS[k] as number)) errors.add(field);
  };
  tooLong('name', 'name'); tooLong('email', 'email'); tooLong('phone', 'phone'); tooLong('message', 'message');
  if (enquiry.kind === 'booking') {
    tooLong('childrenAges', 'childrenAges');
    const whole = (v: unknown) => (typeof v === 'number' && Number.isInteger(v)) || (typeof v === 'string' && DIGITS.test(v.trim()));
    const inRange = (v: unknown, r: { min: number; max: number }) => whole(v) && Number(v) >= r.min && Number(v) <= r.max;
    if (!inRange(input.adults, LIMITS.adults)) errors.add('adults');
    if (input.children !== undefined && input.children !== '' && !inRange(input.children, LIMITS.children)) errors.add('children');
    const apt = input.apartment;
    if (apt !== undefined && apt !== '' && !(typeof apt === 'string' && (APARTMENT_SLUGS as readonly string[]).includes(apt))) errors.add('apartment');
  }
  // Wrong types on structural fields mean a malformed client, not a typo: reject the request.
  if (input.kind !== undefined && input.kind !== 'booking' && input.kind !== 'contact') unexpected.push('kind');
  if (input.locale !== undefined && input.locale !== 'en' && input.locale !== 'ar') unexpected.push('locale');
  for (const k of ['checkIn', 'checkOut'] as const) if (input[k] !== undefined && typeof input[k] !== 'string') errors.add(k);
  return { enquiry, errors: [...errors], unexpected };
}

/** Ages arrive as "4, 9" — one whole number from 0 to 17 per child. */
export function agesValid(ages: string | undefined, children: number): boolean {
  const list = (ages ?? '').split(',').map((a) => a.trim()).filter(Boolean);
  return list.length === children && list.every((a) => /^\d{1,2}$/.test(a) && Number(a) <= 17);
}

export function nights(e: Enquiry): number | undefined {
  if (!isRealDate(e.checkIn) || !isRealDate(e.checkOut)) return undefined;
  const d = (Date.parse(e.checkOut) - Date.parse(e.checkIn)) / 86_400_000;
  return Number.isFinite(d) && d > 0 ? Math.round(d) : undefined;
}
