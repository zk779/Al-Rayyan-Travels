"use client";

import { Eye, EyeOff, Phone, QrCode, RotateCcw, SlidersHorizontal, User, UserRound, X } from "lucide-react";

/**
 * Customization sidebar for a printable invoice. Screen only — it never prints.
 * It is purely presentational: the invoice page owns the state and reads it when it draws the sheet.
 */

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 ${
        checked ? "bg-indigo-600" : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-[22px]" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function Option({ icon: Icon, title, hint, checked, onChange, children, testId }) {
  return (
    <div
      className={`rounded-2xl border p-3.5 transition-colors ${
        checked ? "border-indigo-200 bg-indigo-50/60" : "border-slate-200 bg-white"
      }`}
      data-testid={testId}
    >
      <div className="flex items-start gap-3">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors ${
            checked ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
          }`}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight text-slate-900">{title}</p>
          <p className="mt-0.5 text-xs leading-snug text-slate-500">{hint}</p>
        </div>
        <Switch checked={checked} onChange={onChange} label={title} />
      </div>
      {children}
    </div>
  );
}

export default function InvoiceCustomizer({
  open,
  onOpenChange,
  usePaxName,
  onUsePaxName,
  hideVendor,
  onHideVendor,
  hideQr,
  onHideQr,
  showPhone,
  onShowPhone,
  phone,
  onPhone,
  onReset,
  changed,
}) {
  return (
    <>
      {/* closed: a floating button */}
      {!open && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          data-testid="customizer-open"
          className="fixed right-5 top-24 z-40 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-lg ring-1 ring-slate-200 transition hover:bg-indigo-50 hover:text-indigo-700 print:hidden"
        >
          <SlidersHorizontal className="h-4 w-4" /> Customize
          {changed && <span className="h-2 w-2 rounded-full bg-indigo-500" />}
        </button>
      )}

      {/* open: the sidebar */}
      <aside
        aria-hidden={!open}
        data-testid="customizer"
        className={`fixed right-4 top-20 z-40 flex max-h-[calc(100vh-6rem)] w-[300px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl bg-white/95 shadow-2xl ring-1 ring-slate-200 backdrop-blur transition-all duration-300 print:hidden ${
          open ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-8 opacity-0"
        }`}
      >
        <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 px-5 py-4 text-white">
          <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25">
                <SlidersHorizontal className="h-[18px] w-[18px]" />
              </span>
              <div>
                <h2 className="text-[15px] font-bold leading-tight">Customize invoice</h2>
                <p className="text-[11px] text-indigo-100/90">Changes show on the invoice and the print</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close customization"
              data-testid="customizer-close"
              className="rounded-lg p-1 text-white/80 transition hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Option
            testId="opt-pax"
            icon={usePaxName ? UserRound : User}
            title="Show passenger name"
            hint={usePaxName ? "The passenger's name is printed in the customer section." : "Off: the customer's name is printed."}
            checked={usePaxName}
            onChange={onUsePaxName}
          />

          <Option
            testId="opt-vendor"
            icon={hideVendor ? EyeOff : Eye}
            title="Hide vendor name"
            hint={hideVendor ? "The Vendor column is removed from the table." : "Off: the vendor is shown in the table."}
            checked={hideVendor}
            onChange={onHideVendor}
          />

          <Option
            testId="opt-qr"
            icon={QrCode}
            title="Hide QR code"
            hint={hideQr ? "The ZATCA QR code is not printed." : "Off: the ZATCA QR code is printed."}
            checked={hideQr}
            onChange={onHideQr}
          />

          <Option
            testId="opt-phone"
            icon={Phone}
            title="Customer phone number"
            hint={showPhone ? "Printed in the customer section." : "Off: no phone number is printed."}
            checked={showPhone}
            onChange={onShowPhone}
          >
            {showPhone && (
              <div className="mt-3 pl-12">
                <label htmlFor="inv-phone" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Number to print
                </label>
                <input
                  id="inv-phone"
                  value={phone}
                  onChange={(e) => onPhone(e.target.value)}
                  placeholder="+966 5x xxx xxxx"
                  inputMode="tel"
                  dir="ltr"
                  data-testid="phone-input"
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
                <p className="mt-1 text-[11px] text-slate-400">Type any number — it is only used on this print.</p>
              </div>
            )}
          </Option>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
          <p className="text-[11px] text-slate-400">Nothing here is saved to the invoice.</p>
          <button
            type="button"
            onClick={onReset}
            disabled={!changed}
            data-testid="customizer-reset"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </aside>
    </>
  );
}
