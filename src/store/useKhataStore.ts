import { create } from 'zustand';
import type { ApprovalItem, KhataState, SyncStatus, WsConnectionStatus } from '../types/khata';

type KhataStore = {
  khataState: KhataState | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  approvals: ApprovalItem[];
  approvalsWsStatus: WsConnectionStatus;
  setKhataState: (khataState: KhataState) => void;
  setSyncStatus: (syncStatus: SyncStatus) => void;
  markSynced: () => void;
  setApprovals: (approvals: ApprovalItem[]) => void;
  upsertApproval: (item: ApprovalItem) => void;
  removeApproval: (id: string) => void;
  setApprovalsWsStatus: (status: WsConnectionStatus) => void;
};

export const useKhataStore = create<KhataStore>((set) => ({
  khataState: null,
  syncStatus: 'idle',
  lastSyncedAt: null,
  approvals: [],
  approvalsWsStatus: 'disconnected',
  setKhataState: (khataState) => set({ khataState }),
  setSyncStatus: (syncStatus) => set({ syncStatus }),
  markSynced: () => set({ syncStatus: 'synced', lastSyncedAt: new Date().toISOString() }),
  setApprovals: (approvals) => set({ approvals }),
  upsertApproval: (item) =>
    set((s) => {
      const idx = s.approvals.findIndex((a) => a.id === item.id);
      if (idx >= 0) {
        const next = [...s.approvals];
        next[idx] = { ...next[idx], ...item };
        return { approvals: next };
      }
      return { approvals: [item, ...s.approvals] };
    }),
  removeApproval: (id) =>
    set((s) => ({ approvals: s.approvals.filter((a) => a.id !== id) })),
  setApprovalsWsStatus: (approvalsWsStatus) => set({ approvalsWsStatus }),
}));
