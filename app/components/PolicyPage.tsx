import type { ReactNode } from 'react';
import PolicyLinks from './PolicyLinks';
import copy from './approvedPolicyCopy.json';
import styles from './PolicySurface.module.css';

function inlineLinks(text: string): ReactNode {
  return text.split(/(info@the-elder\.dev|Privacy notice)/).map((part, index) =>
    part === 'info@the-elder.dev' ? <a key={index} href={`mailto:${part}`}>{part}</a> :
      part === 'Privacy notice' ? <a key={index} href="/privacy">{part}</a> : part);
}

function effectiveDate(date: string | undefined) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(parsed);
}

export default function PolicyPage({ kind }: { kind: keyof typeof copy }) {
  const policy = copy[kind];
  const date = effectiveDate(process.env.ELDER_POLICY_EFFECTIVE_DATE);
  return <main className={styles.surface} lang="en">
    <article className={styles.panel} aria-labelledby="policy-title">
      <h1 id="policy-title">{policy.title}</h1>
      {date && <p>Effective date: <time dateTime={process.env.ELDER_POLICY_EFFECTIVE_DATE}>{date}</time></p>}
      <p>{policy.intro}</p>
      {policy.sections.map(({ heading, paragraphs }) => <section key={heading}>
        <h2>{heading}</h2>
        {paragraphs.map(paragraph => <p key={paragraph}>{inlineLinks(paragraph)}</p>)}
      </section>)}
      <PolicyLinks />
    </article>
  </main>;
}
