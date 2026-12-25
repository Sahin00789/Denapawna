import SecondaryPageLayout from './secondary-page-layout';

export default function UserProfilePage() {
  return (
    <SecondaryPageLayout
      id="view-profile"
      title="User Profile"
      subtitle="Account details"
      backView="ledger"
    >
      <div id="user-profile-full" className="space-y-4"></div>
    </SecondaryPageLayout>
  );
}
