import React, { useState, useMemo } from 'react';
import { Plus, Search, Phone, Trash2, AlertCircle } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { Client } from '../types';
import { daysBetween, formatMoney, todayISO, uid } from '../utils/calculations';

export const ClientsView: React.FC = () => {
  const { data, t, currency, hideNumbers, upsertClient, deleteClient, requestConfirm } = useApp();
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState(data.settings.city);
  const [privateNote, setPrivateNote] = useState('');

  const today = todayISO();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.clients.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q) || c.city.toLowerCase().includes(q)
    );
  }, [data.clients, query]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const c: Client = {
      id: uid('cli'),
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      city: city.trim() || data.settings.city,
      privateNote: privateNote.trim(),
      createdAt: today,
    };
    upsertClient(c);
    setName('');
    setPhone('');
    setAddress('');
    setPrivateNote('');
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.clients}</h1>

      <form
        onSubmit={handleAdd}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
      >
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t.quotes.clientNamePlaceholder} className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.phone} className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t.address} className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder={t.city} className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
        <input value={privateNote} onChange={(e) => setPrivateNote(e.target.value)} placeholder={t.clients.privateNote} className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
        <button type="submit" className="min-h-[40px] rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold flex items-center justify-center gap-1">
          <Plus className="w-4 h-4" />
          <span>{t.add}</span>
        </button>
      </form>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.clients.searchPlaceholder}
          className="w-full min-h-[42px] ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.length === 0 && (
          <div className="col-span-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.empty}
          </div>
        )}
        {filtered.map((cl) => {
          const clientPhone = cl.phone.trim();
          const clientWs = data.workshops.filter(
            (w) => w.clientId === cl.id || (clientPhone !== '' && w.clientPhone.trim() === clientPhone)
          );
          const totalPaid = clientWs.reduce((s, w) => s + w.paidAmount, 0);
          const totalRemaining = clientWs.reduce((s, w) => s + Math.max(0, w.agreedPrice - w.paidAmount), 0);
          const latest = [...clientWs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
          const isOverOneYear = latest ? daysBetween(latest.createdAt, today) >= 365 : false;

          return (
            <div key={cl.id} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">{cl.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 tabular-nums">
                    <Phone className="w-3.5 h-3.5" />
                    <span>{cl.phone}</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{cl.address} · {cl.city}</p>
                </div>
                <button
                  type="button"
                  aria-label={t.delete}
                  title={t.delete}
                  onClick={() =>
                    requestConfirm({
                      title: t.delete,
                      message: t.clients.confirmDelete.replace('{name}', cl.name),
                      onConfirm: () => deleteClient(cl.id),
                    })
                  }
                  className="text-slate-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.clients.workshopsCount}</span><p className="text-sm font-semibold tabular-nums mt-0.5">{clientWs.length}</p></div>
                <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.paid}</span><p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">{formatMoney(totalPaid, currency, hideNumbers)}</p></div>
                <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.remaining}</span><p className="text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">{formatMoney(totalRemaining, currency, hideNumbers)}</p></div>
              </div>

              {cl.privateNote && (
                <p className="text-[13px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-lg leading-relaxed">
                  {cl.privateNote}
                </p>
              )}

              {isOverOneYear && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{t.alerts.oneYear}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
