import SecondaryPageLayout from './secondary-page-layout';

export default function BusinessProfilePage() {
  return (
    <SecondaryPageLayout
      id="view-business"
      title="Business Profile"
      subtitle="Manage business details & tax setup"
      backView="ledger"
    >
      <div id="business-profile-full" className="space-y-4"></div>
    </SecondaryPageLayout>
  );
}
