export interface KhataState {
  [key: string]: any;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type WsConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export interface ApprovalItem {
  id: string;
  title: string;
  description?: string;
  requested_by?: string;
  amount?: number | null;
  type?: 'transaction' | 'observer' | 'general';
  status: ApprovalStatus;
  created_at: string;
  updated_at?: string;
}
