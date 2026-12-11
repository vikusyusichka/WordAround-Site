/* /profile/premium — the plans and the free month, or the subscription
   for someone who has one. A Profile sub-screen, so it keeps the Profile rail
   and back button like Language and Appearance. */
import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { PremiumPlans } from '@/components/premium/PremiumPlans';
import { ProfileSubScreenLayout } from '@/components/profile/ProfileSubScreenLayout';

export const Route = createFileRoute('/_authed/profile/premium')({
  component: PremiumScreen,
});

function PremiumScreen() {
  const { t } = useTranslation();
  return (
    <ProfileSubScreenLayout
      active="premium"
      title={t('premium.title')}
      subtitle={t('billing.page.subtitle')}
    >
      <PremiumPlans />
    </ProfileSubScreenLayout>
  );
}
