// #916 brief 2: the one-line API plan banner on the docs and console. Copy is claim-gated: the price is
// read from API_PLANS (the same table the billing page sells from), never typed here.
import { API_PLANS } from './api';

export const BANNER_DISMISS_KEY = 'bt_api_banner_dismissed';

export type BannerAudience = 'signed_out' | 'signed_in';
export type BannerSurface = 'docs' | 'console';

export interface BannerContent {
  readonly line: string;
  readonly cta: string;
  readonly href: '/console/signup' | '/console/billing';
  readonly location: 'docs_banner' | 'console_banner';
}

/** "From $15 a month for one number" comes from the cheapest plan. */
export function cheapestMonthly(): number {
  return Math.min(...API_PLANS.map((p) => p.monthly));
}

export function bannerContent(audience: BannerAudience, surface: BannerSurface): BannerContent {
  const line = `Send from your own WhatsApp number over the API. From $${cheapestMonthly()} a month for one number.`;
  const location = surface === 'docs' ? 'docs_banner' : 'console_banner';
  return audience === 'signed_in'
    ? { line, cta: 'See API plans', href: '/console/billing', location }
    : { line, cta: 'Get an API key', href: '/console/signup', location };
}
