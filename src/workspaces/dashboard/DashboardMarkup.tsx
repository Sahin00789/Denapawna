import DashboardShellPage from './pages/dashboard-shell.page';
import DrawerPage from './pages/drawer.page';

import InputOutputModal from './modals/input-output.modal';
import ItemPickerModal from './modals/item-picker.modal';
import TxDetailModal from './modals/tx-detail.modal';
import BillModal from './modals/bill.modal';
import MultiBillModal from './modals/multi-bill.modal';
import ProductModal from './modals/product.modal';
import ServiceModal from './modals/service.modal';
import CategoryModal from './modals/category.modal';
import RateHistoryModal from './modals/rate-history.modal';
import StockLedgerModal from './modals/stock-ledger.modal';
import AdjustStockModal from './modals/adjust-stock.modal';
import BusinessWizardModal from './modals/business-wizard.modal';
import TaxSetupModal from './modals/tax-setup.modal';
import ObserverModal from './modals/observer.modal';
import UserQrScannerModal from './modals/user-qr-scanner.modal';
import BarcodeScannerModal from './modals/barcode-scanner.modal';
import DueSettlementModal from './modals/due-settlement.modal';
import { AddPartyModal, PartyModal } from './modals/party.modal';
import ApprovalsModal from './modals/approvals.modal';
import ToastModal from './modals/toast.modal';

export default function DashboardMarkup() {
  return (
    <>
      <DashboardShellPage />
      <DrawerPage />
      <InputOutputModal />
      <ItemPickerModal />
      <TxDetailModal />
      <BillModal />
      <MultiBillModal />
      <ProductModal />
      <ServiceModal />
      <CategoryModal />
      <RateHistoryModal />
      <StockLedgerModal />
      <AdjustStockModal />
      <BusinessWizardModal />
      <TaxSetupModal />
      <ObserverModal />
      <UserQrScannerModal />
      <BarcodeScannerModal />
      <DueSettlementModal />
      <PartyModal />
      <AddPartyModal />
      <ApprovalsModal />
      <ToastModal />
    </>
  );
}
