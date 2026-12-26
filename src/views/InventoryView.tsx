import React, { useState } from 'react';
import { Plus, AlertTriangle } from 'lucide-react';
import { useApp } from '../store/useAppStore';
import { Droguerie, StockItem, StockUnit } from '../types';
import { formatMoney, getDroguerieBalance, todayISO, uid } from '../utils/calculations';
import { tLabel } from '../i18n';

/* ================= #7 INVENTORY & STOCK ================= */
export const InventoryView: React.FC = () => {
  const { data, t, currency, hideNumbers, upsertStockItem, recordStockPurchase } = useApp();

  const [name, setName] = useState('');
  const [cat, setCat] = useState('صباغة');
  const [unit, setUnit] = useState<StockUnit>('bucket');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('');
  const [minT, setMinT] = useState('3');

  const [buyItemId, setBuyItemId] = useState(data.stockItems[0]?.id || '');
  const [buyDrgId, setBuyDrgId] = useState(data.drogueries[0]?.id || '');
  const [buyQty, setBuyQty] = useState('1');
  const [buyTotal, setBuyTotal] = useState('');
  const [buyPaidNow, setBuyPaidNow] = useState(false);

  const effectiveBuyItemId = data.stockItems.some((s) => s.id === buyItemId)
    ? buyItemId
    : data.stockItems[0]?.id || '';
  const effectiveBuyDrgId = data.drogueries.some((d) => d.id === buyDrgId)
    ? buyDrgId
    : data.drogueries[0]?.id || '';

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const item: StockItem = {
      id: uid('stk'),
      name: name.trim(),
      category: cat,
      unit,
      unitPrice: Math.max(0, Number(price) || 0),
      quantity: Math.max(0, Number(qty) || 0),
      minThreshold: Math.max(0, Number(minT) || 0),
      createdAt: todayISO(),
    };
    upsertStockItem(item);
    setName('');
    setPrice('');
    setQty('');
  };

  const handleBuy = (e: React.FormEvent) => {
    e.preventDefault();
    const item = data.stockItems.find((s) => s.id === effectiveBuyItemId);
    const drg = data.drogueries.find((d) => d.id === effectiveBuyDrgId);
    if (!item || !drg) return;
    const q = Number(buyQty) || 0;
    if (q <= 0) return;
    const total = Math.max(0, Number(buyTotal) || q * item.unitPrice);
    recordStockPurchase({
      stockItemId: item.id,
      stockItemName: item.name,
      droguerieId: drg.id,
      droguerieName: drg.name,
      quantity: q,
      unitPrice: Math.round(total / q),
      totalCost: total,
      date: todayISO(),
      paidNow: buyPaidNow,
    });
    setBuyQty('1');
    setBuyTotal('');
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.inventory}</h1>

      {/* Add new SKU */}
      <form
        onSubmit={handleAddItem}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-2 sm:grid-cols-7 gap-2.5"
      >
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t.inventory.itemName} className="col-span-2 sm:col-span-2 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
        <select value={unit} onChange={(e) => setUnit(e.target.value as StockUnit)} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
          <option value="liter">{t.unit.liter}</option>
          <option value="kg">{t.unit.kg}</option>
          <option value="bucket">{t.unit.bucket}</option>
          <option value="pack">{t.unit.pack}</option>
        </select>
        <input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={t.unitPrice} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
        <input type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} placeholder={t.inventory.qtyLabel} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
        <input type="number" min="0" value={minT} onChange={(e) => setMinT(e.target.value)} placeholder="Min" className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
        <button type="submit" className="col-span-2 sm:col-span-1 min-h-[40px] rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold flex items-center justify-center gap-1">
          <Plus className="w-4 h-4" />
          <span>{t.add}</span>
        </button>
      </form>

      {/* Purchase from Droguerie (Auto Stock In + Droguerie Debt) */}
      <form
        onSubmit={handleBuy}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
      >
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t.inventory.purchaseTitle}</p>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <select value={effectiveBuyItemId} onChange={(e) => setBuyItemId(e.target.value)} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
            {data.stockItems.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={effectiveBuyDrgId} onChange={(e) => setBuyDrgId(e.target.value)} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
            {data.drogueries.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <input type="number" min="0.1" step="any" value={buyQty} onChange={(e) => setBuyQty(e.target.value)} placeholder={t.inventory.qtyLabel} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
          <input type="number" min="0" value={buyTotal} onChange={(e) => setBuyTotal(e.target.value)} placeholder={t.total} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
          <button type="submit" disabled={!effectiveBuyItemId || !effectiveBuyDrgId} className="min-h-[40px] rounded-lg bg-emerald-600 disabled:opacity-50 text-white text-[13px] font-semibold">{t.inventory.recordPurchase}</button>
        </div>
        <label className="inline-flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={buyPaidNow} onChange={(e) => setBuyPaidNow(e.target.checked)} />
          <span>{t.inventory.paidNowLabel}</span>
        </label>
      </form>

      {/* Stock Grid + Traceability */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data.stockItems.map((s) => {
          const isLow = s.quantity <= s.minThreshold;
          const usedIn = data.materialUsages.filter((u) => u.stockItemId === s.id);
          const lastDrg = data.drogueries.find((d) => d.id === s.lastSupplierId);
          return (
            <div key={s.id} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{tLabel(s.category, t)} · {lastDrg?.name || t.inventory.unknownSupplier}</p>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white mt-0.5 leading-snug">{s.name}</h3>
                </div>
                {isLow && (
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1 shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{t.alerts.lowStock}</span>
                  </span>
                )}
              </div>
              <div className="flex items-end justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{t.inventory.inStock}</span>
                  <p className={`text-xl font-bold tabular-nums leading-tight ${isLow ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
                    {s.quantity} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t.unit[s.unit]}</span>
                  </p>
                </div>
                <div className="text-end">
                  <span className="text-xs text-slate-500 dark:text-slate-400">{t.unitPrice}</span>
                  <p className="text-sm font-semibold tabular-nums">
                    {formatMoney(s.unitPrice, currency, hideNumbers)}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {t.inventory.usedInSites} {usedIn.length}
                {usedIn.length > 0 ? `: ${usedIn.map((u) => data.workshops.find((w) => w.id === u.workshopId)?.title || '').join(', ')}` : ''}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ================= #19 DROGUERIE DEBTS ================= */
export const DrogueriesView: React.FC = () => {
  const { data, t, currency, hideNumbers, upsertDroguerie, recordDrogueriePayment } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState(data.settings.city);

  const [payDrgId, setPayDrgId] = useState(data.drogueries[0]?.id || '');
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'transfer'>('cash');

  const effectivePayDrgId = data.drogueries.some((d) => d.id === payDrgId)
    ? payDrgId
    : data.drogueries[0]?.id || '';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const d: Droguerie = {
      id: uid('drg'),
      name: name.trim(),
      phone: phone.trim(),
      location: location.trim(),
      createdAt: todayISO(),
    };
    upsertDroguerie(d);
    setName('');
    setPhone('');
  };

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(payAmt);
    if (!num || num <= 0 || !effectivePayDrgId) return;
    recordDrogueriePayment({
      droguerieId: effectivePayDrgId,
      amount: num,
      date: todayISO(),
      method: payMethod,
    });
    setPayAmt('');
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{t.nav.drogueries}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleAdd} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t.inventory.droguerieName} className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.phone} className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t.inventory.locationLabel} className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          <button type="submit" className="min-h-[40px] rounded-lg bg-[#0F4C5C] text-white text-[13px] font-semibold">{t.inventory.addDroguerie}</button>
        </form>

        <form onSubmit={handlePay} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select value={effectivePayDrgId} onChange={(e) => setPayDrgId(e.target.value)} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
            {data.drogueries.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <input required min="1" type="number" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} placeholder={t.amount} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm tabular-nums" />
          <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'cash' | 'transfer')} className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
            <option value="cash">{t.inventory.cash}</option>
            <option value="transfer">{t.inventory.transfer}</option>
          </select>
          <button type="submit" disabled={!effectivePayDrgId} className="min-h-[40px] rounded-lg bg-emerald-600 disabled:opacity-50 text-white text-[13px] font-semibold">{t.inventory.recordPayment}</button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.drogueries.map((d) => {
          const bal = getDroguerieBalance(d, data.stockPurchases, data.drogueriePayments);
          return (
            <div key={d.id} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div>
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">{d.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">{d.location} · {d.phone}</p>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.inventory.totalPurchased}</span><p className="text-sm font-semibold tabular-nums mt-0.5">{formatMoney(bal.totalPurchased, currency, hideNumbers)}</p></div>
                <div><span className="text-xs text-slate-500 dark:text-slate-400">{t.inventory.totalPaid}</span><p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">{formatMoney(bal.totalPaid, currency, hideNumbers)}</p></div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{bal.balance < 0 ? t.inventory.heOwesUs : t.inventory.weOweHim}</span>
                  <p className={`text-sm font-semibold tabular-nums mt-0.5 ${bal.balance > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {formatMoney(Math.abs(bal.balance), currency, hideNumbers)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
