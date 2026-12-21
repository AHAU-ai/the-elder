import type { NextRequest } from 'next/server';

// Next can normalize its internal request URL hostname. Use the inbound Host
// (what the browser requested) with the request's parsed protocol. A browser
// cannot set Host, Origin or Sec-Fetch-Site through script.
export function isSameOriginMutation(req: NextRequest): boolean {
  const host = req.headers.get('host') ?? req.nextUrl.host;
  const site = req.headers.get('sec-fetch-site');
  return req.headers.get('origin') === `${req.nextUrl.protocol}//${host}` && (site === null || site === 'same-origin');
}
