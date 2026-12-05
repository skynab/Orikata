import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

/** Who owns Orikata (see LICENSE): the same in every language. */
const COPYRIGHT = '© 2026 Zaro Software LLC';

/** The links at the bottom of the gallery and the other scrolling pages: questions, the privacy policy and the open-source notices, then the copyright and the app's version. */
export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="footer">
      <nav aria-label={t('footer.label')}>
        <Link to="/faq">{t('footer.faq')}</Link>
        <Link to="/privacy">{t('footer.privacy')}</Link>
        <Link to="/licences">{t('footer.licences')}</Link>
      </nav>
      <p className="footer-version">
        {COPYRIGHT} · {t('footer.version', { version: __APP_VERSION__ })}
      </p>
    </footer>
  );
}
