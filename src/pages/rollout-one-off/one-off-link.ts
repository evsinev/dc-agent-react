import routing from '@routing';

const PREFIX = '#y=';

/** The operator refuses a larger YAML. */
const MAX_BYTES = 32 * 1024;

export function isTooLarge(yaml: string): boolean {
  return new TextEncoder().encode(yaml).length > MAX_BYTES;
}

/** `https://<operator>/dc-operator/rollouts/one-off#y=<base64url>`: a fragment does not get into access logs. */
export function oneOffLink(yaml: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(yaml)) {
    binary += String.fromCharCode(byte);
  }
  const encoded = btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  return `${window.location.origin}${process.env.PUBLIC_BASE_PATH ?? ''}${routing.rolloutOneOff}${PREFIX}${encoded}`;
}

/** The YAML of a link's fragment, `undefined` when there is none. Throws when it is damaged. */
export function yamlFromFragment(hash: string): string | undefined {
  if (!hash.startsWith(PREFIX)) {
    return undefined;
  }
  const encoded = hash.slice(PREFIX.length);
  if (
    !encoded ||
    encoded.replaceAll('=', '').length > Math.ceil((MAX_BYTES * 4) / 3) ||
    !/^[A-Za-z0-9_-]+=*$/.test(encoded)
  ) {
    throw new Error('The link is damaged: the part after #y= must be base64url of a YAML, up to 32 KiB.');
  }
  try {
    const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/').replaceAll('=', ''));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  } catch {
    throw new Error('The link is damaged: the part after #y= is cut or is not base64url of a UTF-8 text.');
  }
}
