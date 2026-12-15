import { CreditCard, Clock } from 'lucide-react';

export default function PaymentPage() {
  return (
    <div className="flex min-h-[65vh] items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
          <CreditCard className="h-7 w-7" />
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
          <Clock className="h-3.5 w-3.5" />
          Coming Soon
        </span>
        <h1 className="mt-4 text-xl font-bold text-slate-900">Payments & Billing</h1>
        <p className="mt-2 text-sm text-slate-500">
          Fee collection, invoices, and payment tracking for your institute will be available here soon.
        </p>
      </div>
    </div>
  );
}
