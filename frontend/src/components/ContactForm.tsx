'use client';

import { useState } from 'react';
import { Button }    from '@/components/ui/Button';
import { Input }     from '@/components/ui/Input';
import { Textarea }  from '@/components/ui/Textarea';
import { FormField } from '@/components/ui/FormField';
import { toast }     from '@/lib/toast';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

export function ContactForm() {
  const [submitting, setSubmitting] = useState(false);
  const [submitted,  setSubmitted]  = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form    = event.currentTarget;
    const data    = new FormData(form);
    const payload = {
      name:    String(data.get('name')    ?? ''),
      email:   String(data.get('email')   ?? ''),
      message: String(data.get('message') ?? ''),
      website: String(data.get('website') ?? ''), // honeypot
    };

    if (!payload.name || !payload.email || payload.message.length < 10) {
      toast.error('Please fill in your name, email, and a message of at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/contact`, {
        method:  'POST',
        headers: { 'content-type': 'application/json' },
        body:    JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Request failed: ${res.status}`);
      toast.success('Message sent', 'We will respond if a reply is needed.');
      form.reset();
      setSubmitted(true);
    } catch {
      toast.error('Could not send message', 'Please try again shortly.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div
        role="status"
        className="rounded-lg border border-success/30 bg-success-light px-4 py-6 text-sm text-success-dark"
      >
        Thank you — your message has been received. We will respond if a reply is needed.
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
      <FormField label="Your name" htmlFor="contact-name" required>
        <Input id="contact-name" name="name" type="text" required maxLength={120} />
      </FormField>

      <FormField label="Email" htmlFor="contact-email" required>
        <Input id="contact-email" name="email" type="email" required maxLength={200} />
      </FormField>

      <FormField label="Message" htmlFor="contact-message" required>
        <Textarea
          id="contact-message"
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={6}
          placeholder="Listing correction, removal request, partnership inquiry…"
        />
      </FormField>

      {/* Honeypot — hidden from real users */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <Button type="submit" loading={submitting} size="lg">
        Send message
      </Button>
    </form>
  );
}
