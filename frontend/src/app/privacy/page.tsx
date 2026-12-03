import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'Privacy and data handling disclosures for Waliin Jobs.',
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">Privacy</h1>
      <div className="mt-6 space-y-6 text-sm leading-relaxed text-muted">
        <p>
          Waliin Jobs is a public job directory. We aim to collect and process the minimum data
          needed to run the service.
        </p>
        <section>
          <h2 className="text-base font-bold text-ink">What we store</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5">
            <li>
              Job listings and their source metadata (title, employer, location, dates, original
              links) collected from permitted sources.
            </li>
            <li>
              Contact form submissions are used only to respond to your message and are not sold
              or shared for marketing.
            </li>
            <li>
              Basic operational logs (request identifiers, error codes) for security and
              reliability. We do not log passwords, session cookies, or API tokens.
            </li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-bold text-ink">Cookies</h2>
          <p>
            The public site does not use advertising or cross-site tracking cookies. Administrative
            sessions use HttpOnly cookies required for login security.
          </p>
        </section>
        <section>
          <h2 className="text-base font-bold text-ink">Your choices</h2>
          <p>
            You browse the site without an account. To request access to or deletion of data you
            submitted through the contact form, use the{' '}
            <a href="/contact" className="font-medium text-brand hover:underline">contact page</a>.
          </p>
        </section>
        <section>
          <h2 className="text-base font-bold text-ink">Changes</h2>
          <p>We will update this page if the platform’s data practices change.</p>
        </section>
      </div>
    </div>
  );
}
