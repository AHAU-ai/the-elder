import styles from './PolicySurface.module.css';

export default function PolicyLinks() {
  return <nav aria-label="Policies" className={styles.links} lang="en">
    <a href="/privacy">Privacy notice</a>
    <a href="/terms">Terms of use</a>
  </nav>;
}
