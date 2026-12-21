// Google Search Console "HTML tag" verification value (public, not a secret).

/** A configuration error the build CLI reports as "error: <message>" with exit code 1. */
export class SiteConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SiteConfigError';
  }
}

const TOKEN = /^[A-Za-z0-9_-]{10,100}$/;

/**
 * Returns the verification token to render ('' renders nothing).
 * A non-empty GOOGLE_SITE_VERIFICATION wins over config/site.json googleSiteVerification;
 * a missing or empty config value means no tag.
 */
export function resolveSiteVerification(configValue, envValue) {
  const fromEnv = typeof envValue === 'string' && envValue !== '';
  const value = fromEnv ? envValue : configValue === undefined ? '' : configValue;
  const label = fromEnv ? 'GOOGLE_SITE_VERIFICATION' : 'config/site.json googleSiteVerification';
  if (value === '') return '';
  if (typeof value !== 'string' || !TOKEN.test(value)) {
    throw new SiteConfigError(`${label} is not a valid Google site verification token: use only the content value, 10-100 letters, digits, "-" or "_"`);
  }
  return value;
}
