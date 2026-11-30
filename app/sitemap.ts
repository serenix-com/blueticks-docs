import type { MetadataRoute } from 'next';
import { source } from '@/lib/source';
import { buildSitemapEntries } from '@/lib/sitemap';
import { API_PLANS_ENABLED } from '@/lib/plans';

export const revalidate = false;

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemapEntries(source.getPages(), API_PLANS_ENABLED ? ['/pricing'] : []);
}
