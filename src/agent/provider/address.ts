// The address rule of a server (D27, p1-openai-compatible, reused by the models store in D64). An address must parse as a
// URL, use http or https, and carry no user name or password. Pure: no adapter or SDK import, so main's models store can
// check an address without loading the adapters. The reason never echoes the address.

/** The rule an address breaks, or null when it is usable. Never echoes the address. */
export function addressProblem(baseURL: string): string | null {
  let url: URL;
  try {
    url = new URL(baseURL);
  } catch {
    return 'the base URL does not parse as a URL';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'the base URL must use http or https';
  }
  if (url.username !== '' || url.password !== '') {
    return 'the base URL must not contain a user name or a password';
  }
  return null;
}
