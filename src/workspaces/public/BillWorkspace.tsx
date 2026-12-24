import BillPage from './pages/bill.page';

export default function BillWorkspace() {
  const path = window.location.pathname.replace(/^\/bill\/?/, '');
  const id = decodeURIComponent(path.split('/')[0] || '') || new URLSearchParams(window.location.search).get('id') || '';
  return <BillPage billId={id} />;
}
