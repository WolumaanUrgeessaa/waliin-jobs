import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'About',
  description:
    'How Waliin Jobs aggregates permitted job listings for Ethiopia, and what the platform does and does not do.',
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">About Waliin Jobs</h1>
      <div className="mt-6 space-y-6 text-sm leading-relaxed text-muted">
        <p>
          Waliin Jobs is a job discovery platform focused on Ethiopia. We collect job listings
          from permitted sources — official APIs, authorized feeds, employer submissions, and
          partners — normalize them, and present them in one searchable, mobile-friendly
          directory.
        </p>
        <section>
          <h2 className="text-base font-bold text-ink">What we do</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5">
            <li>Aggregate listings from sources whose terms and access rules have been reviewed.</li>
            <li>Show source attribution, original links, publication dates, and freshness.</li>
            <li>Detect duplicates and expired listings so the directory stays useful.</li>
            <li>Send every applicant to the original employer or publisher to apply.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-bold text-ink">What we do not do</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5">
            <li>We do not accept applications or act on behalf of candidates.</li>
            <li>We do not bypass paywalls, logins, CAPTCHAs, or access controls.</li>
            <li>We do not verify employers unless a listing is explicitly marked as verified.</li>
            <li>We do not guarantee complete coverage of every vacancy in Ethiopia.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-bold text-ink">For employers and publishers</h2>
          <p>
            If you publish vacancies and would like them included — or you need a correction or
            removal — please <a href="/contact" className="font-medium text-brand hover:underline">contact us</a>.
            We respond to valid correction and removal requests.
          </p>
        </section>
      </div>
    </div>
  );
}
