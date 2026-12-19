import styles from './CrisisHelpLink.module.css';

// A plain, server-rendered link, not a dialog or a model feature. The target
// is a static file outside the app layout, auth, and reading routes.
export default function CrisisHelpLink({ persistent = false }: { persistent?: boolean }) {
  return <a href="/crisis-help.html" data-elder-crisis-link={persistent ? '' : undefined} className={persistent ? styles.persistent : styles.inline} lang="en">Get crisis help</a>;
}
