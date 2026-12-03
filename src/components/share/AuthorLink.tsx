/* "by <name>" on a shared set, folder or test — the name opens the author's
   page with everything they share publicly. */
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

interface AuthorLinkProps {
  ownerId: string;
  ownerName: string;
  /** Text colour; the link inherits it and underlines on hover. */
  color?: string;
}

export const AuthorLink = ({ ownerId, ownerName, color }: AuthorLinkProps) => {
  const { t } = useTranslation();
  const name = ownerName || t('sharedSet.unknownAuthor');
  if (!ownerId) return <>{t('sharedSet.byAuthor', { name })}</>;
  /* The sentence is translated whole ("by {{name}}", "автор: {{name}}"), so
     the name is cut out of it and made the link, wherever it sits. */
  const sentence = t('sharedSet.byAuthor', { name: '\u0000' });
  const [before, after = ''] = sentence.split('\u0000');
  return (
    <>
      {before}
      <Link
        to="/u/$uid"
        params={{ uid: ownerId }}
        className="rounded underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:outline-none"
        style={color ? { color } : undefined}
      >
        {name}
      </Link>
      {after}
    </>
  );
};
