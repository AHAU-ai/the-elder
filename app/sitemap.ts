import type { MetadataRoute } from 'next';
import { isPreviewDeployment, publicPageUrls } from './site-metadata';

export default function sitemap(): MetadataRoute.Sitemap {
  return isPreviewDeployment ? [] : publicPageUrls().map((url) => ({ url }));
}
