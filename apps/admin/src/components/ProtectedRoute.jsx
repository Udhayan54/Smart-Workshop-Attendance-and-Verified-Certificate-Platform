import React from 'react';
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProtectedRoute = ({ children }) => {
  const { user, loading, refreshUser } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3EBDD] flex flex-col items-center justify-center text-[#092F2D] gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#013230]" />
        <p className="text-sm text-[#4A6866]">Connecting to Admin CRM...</p>
      </div>
    );
  }

  if (!user || user.role !== 'Administrator') {
    return (
      <div className="min-h-screen bg-[#F3EBDD] flex items-center justify-center p-4">
        <div className="rounded-2xl bg-white border border-[#E8EAE7] p-8 text-center max-w-md w-full shadow-xs">
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#092F2D]">Admin Session Required</h2>
          <p className="text-sm text-[#4A6866] mt-1">
            Unable to establish an Administrator session. Ensure the backend is running on{' '}
            <code className="text-[#013230]">127.0.0.1:5000</code> with{' '}
            <code className="text-[#013230]">DEV_AUTH_BYPASS=true</code> and{' '}
            <code className="text-[#013230]">SEED_ADMIN_EMAIL</code> configured.
          </p>
          <button
            type="button"
            onClick={() => void refreshUser()}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-[#092F2D]"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default ProtectedRoute;
