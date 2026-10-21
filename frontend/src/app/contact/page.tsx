import type { Metadata } from 'next';
import { ContactForm } from '@/components/ContactForm';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Contact Waliin Jobs for listing corrections, removal requests, source partnerships or general questions.',
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">Contact us</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Use this form for listing corrections, removal requests, source partnerships, or general
        questions. Publishers and employers: include the listing URL so we can act quickly.
      </p>
      <div className="mt-8">
        <ContactForm />
      </div>
    </div>
  );
}
