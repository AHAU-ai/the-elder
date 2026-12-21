import type { MetadataRoute } from 'next';
import { isPreviewDeployment, publicUrl } from './site-metadata';

export default function robots(): MetadataRoute.Robots {
  if (isPreviewDeployment) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    // Leave excluded HTML routes crawlable so bots can see their noindex tags.
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: publicUrl('/sitemap.xml'),
  };
}
