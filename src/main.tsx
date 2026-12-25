import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import SupabaseRealtimeQuerySync from './components/SupabaseRealtimeQuerySync';
import { queryClient } from './lib/queryClient';
import './styles/index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SupabaseRealtimeQuerySync />
      <App />
      <Toaster position="top-center" toastOptions={{ duration: 2600 }} />
    </QueryClientProvider>
  </StrictMode>
);
