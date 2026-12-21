import type { Metadata } from 'next';

// Use the verified public hostname, not VERCEL_URL (a protected deployment).
// Change this alongside the public DNS cutover if the canonical domain moves.
const PUBLIC_ORIGIN = 'https://the-elder.vercel.app';
export const publicUrl = (path: string) => `${PUBLIC_ORIGIN}${path}`;
export const isPreviewDeployment = process.env.VERCEL_ENV === 'preview';

// Deliberate allowlist: do not discover routes from the filesystem or database.
// Account pages, diagnostics, unlisted shares, and unreleased routes are excluded.
const PUBLIC_PAGES = {
  '/': {
    title: 'The Elder | AI Myth Guide',
    description: 'The Elder is an AI myth guide for personal reflection. Share what you are living through and receive a story to reflect on, not a prediction or diagnosis.',
  },
  '/about': {
    title: 'About The Elder | Purpose and Tradition',
    description: 'Read The Elder’s purpose statement and learn how it draws on mythic traditions for personal reflection.',
  },
  '/membership': {
    title: 'Membership | The Elder',
    description: 'Learn what membership includes, sign in, or manage an existing membership with The Elder.',
  },
  '/tradition-bearers': {
    title: 'For Tradition Bearers | The Elder',
    description: 'Learn how tradition bearers can contact The Elder about their lineage and how an inquiry is reviewed.',
  },
  '/fire-meditation': {
    title: 'Fire Meditation | The Elder',
    description: 'Sit with a wordless fire meditation from The Elder. No account or reading is needed.',
  },
};

const sharedImage = {
  url: publicUrl('/og-image.png'), // Existing static PNG in public/, never generated per request.
  width: 1200,
  height: 630,
  alt: 'The Elder, AI myth guide.',
};

function socialMetadata(title: string, description: string) {
  return {
    title,
    description,
    openGraph: { title, description, type: 'website' as const, siteName: 'The Elder', images: [sharedImage] },
    twitter: { title, description, card: 'summary_large_image' as const, images: [sharedImage] },
  };
}

// Generic previews never include seeker data. Routes must opt in to indexing.
export const defaultSiteMetadata: Metadata = {
  ...socialMetadata(PUBLIC_PAGES['/'].title, PUBLIC_PAGES['/'].description),
  authors: [{ name: 'Temporal Bridges Institute' }],
  robots: 'noindex, follow',
};

export function publicPageMetadata(path: keyof typeof PUBLIC_PAGES): Metadata {
  const { title, description } = PUBLIC_PAGES[path];
  const url = publicUrl(path);
  const social = socialMetadata(title, description);
  return {
    ...social,
    alternates: { canonical: url },
    robots: isPreviewDeployment ? 'noindex, follow' : 'index, follow',
    openGraph: { ...social.openGraph, url },
  };
}

export function publicPageUrls(): string[] {
  return Object.keys(PUBLIC_PAGES).map(publicUrl);
}
