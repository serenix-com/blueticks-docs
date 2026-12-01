// #2839: the backend wants E.164 with a leading "+" (POST /v1/numbers). People type the bare country-code form.
/** "35797418529" or "357 97 418529" -> "+35797418529". Anything already starting with "+" only loses spaces/dashes. */
export function toE164Input(raw: string): string {
  const t = raw.trim();
  if (t === '') return t;
  const compact = t.replace(/[\s().-]/g, '');
  if (compact.startsWith('+')) return compact;
  return /^[1-9][0-9]{7,14}$/.test(compact) ? `+${compact}` : compact;
}
