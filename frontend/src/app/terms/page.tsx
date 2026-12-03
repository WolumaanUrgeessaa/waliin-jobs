import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'Terms of use, source attribution policy and limitations for Waliin Jobs.',
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">Terms of use</h1>
      <div className="mt-6 space-y-6 text-sm leading-relaxed text-muted">
        <p>
          By using Waliin Jobs you agree to use the service for lawful personal job-search
          purposes and not to disrupt the platform or misuse listing data.
        </p>
        <section>
          <h2 className="text-base font-bold text-ink">Listings & attribution</h2>
          <p>
            Listings belong to their original publishers. Waliin Jobs aggregates and indexes
            permitted listings, shows the source, and links to the original page. Do not
            reproduce listings without respecting the original publisher’s terms.
          </p>
        </section>
        <section>
          <h2 className="text-base font-bold text-ink">No employment guarantee</h2>
          <p>
            We do not employ job seekers, do not charge for applications, and cannot guarantee
            the accuracy, completeness, or legitimacy of any listing. Always verify vacancies
            independently and never pay money to obtain a job.
          </p>
        </section>
        <section>
          <h2 className="text-base font-bold text-ink">Corrections & removal</h2>
          <p>
            Publishers and employers can request corrections or removals through the{' '}
            <a href="/contact" className="font-medium text-brand hover:underline">contact page</a>.
            We honour valid removal requests promptly.
          </p>
        </section>
        <section>
          <h2 className="text-base font-bold text-ink">Limitations</h2>
          <p>
            The service is provided “as is” without warranties of any kind, to the extent
            permitted by applicable law.
          </p>
        </section>
      </div>
    </div>
  );
}
