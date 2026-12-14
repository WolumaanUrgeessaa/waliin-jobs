import Image from 'next/image';
import Link from 'next/link';
import type { PublicRuntimeSettings } from './PublicSettingsProvider';

type GeneralSettings = PublicRuntimeSettings['general'];

function safeExternalUrl(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function Footer({ general }: { general?: GeneralSettings }) {
  const year = new Date().getFullYear();
  const platformName = general?.platformName?.trim() || 'Waliin Jobs';
  const description = general?.siteDescription?.trim()
    || 'A job discovery platform for Ethiopia. We aggregate permitted listings and send every applicant to the original employer or publisher to apply.';
  const website = safeExternalUrl(general?.websiteUrl);
  const socials = [
    ['Twitter', general?.socialTwitter],
    ['Facebook', general?.socialFacebook],
    ['LinkedIn', general?.socialLinkedIn],
  ].flatMap(([label, value]) => {
    const href = safeExternalUrl(value);
    return href ? [{ label, href }] : [];
  });

  return (
    <footer className="mt-16 bg-brand-dark text-brand-light">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <div className="flex items-center gap-3">
            <Image src="/icon.png" alt="" width={40} height={40} />
            <div>
              <p className="text-lg font-bold text-white">{platformName}</p>
              <p className="text-sm text-brand-light/80">Better Jobs • Brighter Futures</p>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-brand-light/80">{description}</p>
          {website ? (
            <a href={website} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-brand-light/80 hover:text-white">
              Visit {platformName}
            </a>
          ) : null}
        </div>

        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-white">Explore</p>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              ['/jobs', 'Browse jobs'],
              ['/categories', 'Job categories'],
              ['/locations', 'Locations'],
              ['/candidates', 'Talent directory'],
              ['/career/register', 'Career profile'],
              ['/employer/login', 'Employer portal'],
              ['/impact', 'Waliin Impact'],
              ['/contact', 'Contact & corrections'],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="text-brand-light/80 transition-colors hover:text-white">{label}</Link>
              </li>
            ))}
          </ul>
          {general?.supportEmail || general?.supportPhone ? (
            <div className="mt-5 space-y-2 text-sm">
              {general.supportEmail ? <p><a href={`mailto:${general.supportEmail}`} className="hover:text-white">{general.supportEmail}</a></p> : null}
              {general.supportPhone ? <p><a href={`tel:${general.supportPhone}`} className="hover:text-white">{general.supportPhone}</a></p> : null}
            </div>
          ) : null}
        </div>

        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-white">Information</p>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              ['/about', 'About & how it works'],
              ['/privacy', 'Privacy'],
              ['/terms', 'Terms of use'],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="text-brand-light/80 transition-colors hover:text-white">{label}</Link>
              </li>
            ))}
          </ul>
          {socials.length > 0 ? (
            <ul className="mt-5 flex flex-wrap gap-4 text-sm">
              {socials.map((social) => (
                <li key={social.label}>
                  <a href={social.href} target="_blank" rel="noreferrer" className="text-brand-light/80 hover:text-white">{social.label}</a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-brand-light/70">
          © {year} {platformName}. Listings are collected from permitted sources with attribution.
          Waliin Jobs is not the employer and does not accept applications on behalf of employers.
        </p>
      </div>
    </footer>
  );
}
