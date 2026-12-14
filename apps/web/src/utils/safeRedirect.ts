/** The `next` query value if it is a path inside this app, else "/". Blocks open redirects such as `//evil.com`. */
export function safeRedirectPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}
