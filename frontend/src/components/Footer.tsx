import Image from 'next/image';
import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-16 bg-brand-dark text-brand-light">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <div className="flex items-center gap-3">
            <Image src="/icon.png" alt="" width={40} height={40} />
            <div>
              <p className="text-lg font-bold text-white">Waliin Jobs</p>
              <p className="text-sm text-brand-light/80">Better Jobs • Brighter Futures</p>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-brand-light/80">
            A job discovery platform for Ethiopia. We aggregate permitted listings and send every
            applicant to the original employer or publisher to apply.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-white">Explore</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link className="hover:text-white" href="/jobs">
                Browse jobs
              </Link>
            </li>
            <li>
              <Link className="hover:text-white" href="/categories">
                Job categories
              </Link>
            </li>
            <li>
              <Link className="hover:text-white" href="/locations">
                Locations
              </Link>
            </li>
            <li>
              <Link className="hover:text-white" href="/contact">
                Contact & corrections
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-white">Information</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link className="hover:text-white" href="/about">
                About & how it works
              </Link>
            </li>
            <li>
              <Link className="hover:text-white" href="/privacy">
                Privacy
              </Link>
            </li>
            <li>
              <Link className="hover:text-white" href="/terms">
                Terms of use
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-brand-light/70">
          Listings are collected from permitted sources with attribution. Waliin Jobs is not the
          employer and does not accept applications on behalf of employers.
        </p>
      </div>
    </footer>
  );
}
