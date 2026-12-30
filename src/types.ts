export type LanguageCode = 'dar' | 'ar' | 'fr' | 'en' | 'es' | 'zgh';
export type ThemeMode = 'light' | 'dark' | 'auto';
export type CurrencyCode = 'MAD' | 'EUR' | 'USD';

export type WorkshopType = 'labor_only' | 'labor_materials' | 'materials_only';
export type WorkshopStatus = 'new' | 'in_progress' | 'completed' | 'paid' | 'settled' | 'cancelled';

export type PartnerContribution = 'money' | 'labor' | 'material' | 'client';
export type PartnershipMode = 'equal' | 'percentage' | 'labor';

export interface Partner {
  id: string;
  name: string;
  phone: string;
  sharePercent: number;
  contribution: PartnerContribution;
  outOfPocket: number; // money put from own pocket returned before profit split
  mode: PartnershipMode;
  confirmed: boolean;
}

export interface ChecklistTask {
  id: string;
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  room: string;
  category: 'prep' | 'walls' | 'ceiling' | 'wood' | 'iron' | 'finish' | 'delivery';
  title: string;
  weight: number;
  done: boolean;
  doneBy?: string;
  note?: string;
  photoBefore?: string;
  photoAfter?: string;
  updatedAt?: string;
}

export interface WorkshopConditions {
  surfaceState: 'new' | 'old';
  hasHumidity: boolean;
  hasHoles: boolean;
  hasCracks: boolean;
  hasOldPaint: boolean;
  workTier: 'simple' | 'jotun_clean' | 'decor';
  rooms: string[];
}

export interface WorkshopDailyNote {
  id: string;
  date: string; // YYYY-MM-DD
  text: string;
  createdAt: string;
  author?: string;
}

export interface Workshop {
  id: string;
  title: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientAddress: string;
  serviceType: string;
  serviceDescription: string;
  workshopType: WorkshopType;
  agreedPrice: number;
  paidAmount: number;
  expectedProfitMargin: number; // %
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: WorkshopStatus;
  partnersLocked: boolean;
  partners: Partner[];
  conditions: WorkshopConditions;
  checklist: ChecklistTask[];
  assignedWorkerIds: string[];
  dailyNotes?: WorkshopDailyNote[];
  archived?: boolean;
  settledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseSource = 'workshop_box' | 'partner_pocket';

export interface Expense {
  id: string;
  workshopId: string;
  category: string; // 'materials' | 'labor' | 'food' | 'fuel' | 'rental' | 'other' or custom
  amount: number;
  date: string;
  paidBy: string;
  source: ExpenseSource;
  partnerId?: string;
  note: string;
  receiptImage?: string;
  createdAt: string;
}

export type WorkerTrade =
  | 'master'
  | 'assistant'
  | 'blacksmith'
  | 'carpenter'
  | 'electrician'
  | 'plumber'
  | 'painter'
  | 'driver'
  | 'guard'
  | 'employee'
  | 'other';
export type PayMode = 'day' | 'hour';
export type WorkerPayBasis = 'day' | 'hour' | 'month';
export type WorkerContractType = 'daily' | 'monthly' | 'task' | 'cdi' | 'cdd';
export type WorkerPaymentMethod = 'cash' | 'bank';
export type WorkerMaritalStatus = 'single' | 'married';
export type WorkerRating = 'excellent' | 'good' | 'average' | 'weak';

export interface WorkerDocuments {
  cinImage?: string;
  contractImage?: string;
  medicalCertImage?: string;
}

export interface WorkerAttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'work' | 'absence' | 'overtime';
  days?: number; // for 'work' (default 1) or 'absence' (default 1)
  hours?: number; // for 'overtime' or hourly 'work'
  reason?: string; // absence reason or note
  workshopId?: string;
  createdAt: string;
}

export interface Worker {
  id: string;
  name: string;
  nameAr?: string;
  photo?: string;
  cin?: string;
  birthDate?: string;
  birthPlace?: string;
  phone: string;
  whatsapp?: string;
  address?: string;
  city?: string;
  maritalStatus?: WorkerMaritalStatus;
  childrenCount?: number;
  trade: WorkerTrade;
  specialty?: string;
  contractType?: WorkerContractType;
  startDate?: string;
  payMode: PayMode;
  payBasis?: WorkerPayBasis;
  dailyRate: number;
  hourlyRate: number;
  monthlyRate?: number;
  paymentMethod?: WorkerPaymentMethod;
  rib?: string;
  cnss?: string;
  currentWorkshopId?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  documents?: WorkerDocuments;
  notes?: string;
  rating?: WorkerRating;
  lastPaymentDate?: string;
  attendanceRecords?: WorkerAttendanceRecord[];
  totalPaidManual: number; // settled payments outside advances
  archived?: boolean;
  createdAt: string;
}

export interface TimeEntry {
  id: string;
  workshopId: string;
  personType: 'worker' | 'partner';
  personId: string;
  personName: string;
  startTime: string; // ISO
  endTime?: string;  // ISO if finished
  pausedAt?: string; // ISO if paused
  accumulatedMs: number;
  status: 'running' | 'paused' | 'stopped';
  rateSnapshot: number;
  payModeSnapshot: PayMode;
  note?: string;
}

export interface Advance {
  id: string;
  workshopId: string;
  personType: 'worker' | 'partner';
  personId: string;
  personName: string;
  amount: number;
  date: string;
  note: string;
  createdAt: string;
}

export type StockUnit = 'liter' | 'kg' | 'bucket' | 'pack';

export interface StockItem {
  id: string;
  name: string;
  category: string;
  unit: StockUnit;
  unitPrice: number;
  quantity: number;
  minThreshold: number;
  lastSupplierId?: string;
  createdAt: string;
}

export interface StockPurchase {
  id: string;
  stockItemId: string;
  stockItemName: string;
  droguerieId: string;
  droguerieName: string;
  quantity: number;
  unitPrice: number;
  totalCost: number;
  date: string;
  invoiceRef?: string;
  paidNow: boolean;
  note?: string;
  createdAt: string;
}

export interface WorkshopMaterialUsage {
  id: string;
  workshopId: string;
  stockItemId: string;
  stockItemName: string;
  unit: StockUnit;
  unitPrice: number;
  deliveredQty: number;
  consumedQty: number;
  returnedQty: number;
  wastedQty: number;
  date: string;
  note?: string;
  linkedExpenseId?: string;
}

export interface Droguerie {
  id: string;
  name: string;
  phone: string;
  location: string;
  note?: string;
  createdAt: string;
}

export interface DrogueriePayment {
  id: string;
  droguerieId: string;
  amount: number;
  date: string;
  method: 'cash' | 'transfer';
  note?: string;
  createdAt: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  privateNote: string;
  createdAt: string;
}

export type RoomKind = 'bedroom' | 'salon' | 'kitchen' | 'corridor' | 'bath' | 'custom';
export type WallFinish = 'simple' | 'jotun_clean' | 'decor_wood' | 'decor_marble' | 'decor_stone' | 'stucco' | 'wallpaper';
export type WoodFinish = 'normal' | 'varnish' | 'lacquer' | 'faux_wood' | 'repair_paint';
export type IronFinish = 'normal' | 'anti_rust' | 'sand_primer_paint' | 'lacquer';
export type SurfaceCondition = 'new' | 'old' | 'rusty' | 'needs_repair';

export interface QuoteWoodItem {
  id: string;
  kind: 'room_door' | 'main_door' | 'wood_window' | 'kitchen_cabinet' | 'table' | 'sedari' | 'wood_ceiling';
  count: number;
  areaM2: number;
  condition: SurfaceCondition;
  finish: WoodFinish;
  coats: 1 | 2;
}

export interface QuoteIronItem {
  id: string;
  kind: 'iron_door' | 'garage_door' | 'iron_window' | 'window_grille' | 'door_grille' | 'balcony_rail' | 'roof_guard';
  count: number;
  areaM2: number;
  condition: SurfaceCondition;
  finish: IronFinish;
  coats: 1 | 2;
}

export interface QuoteRoom {
  id: string;
  name: string;
  kind: RoomKind;
  wallArea: number;
  ceilingArea: number;
  wallFinish: WallFinish;
  ceilingFinish: 'simple' | 'jotun_clean' | 'stucco';
  woodItems: QuoteWoodItem[];
  ironItems: QuoteIronItem[];
}

export interface QuoteEstimate {
  id: string;
  title: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  workshopType: 'labor_only' | 'labor_materials';
  estimatedDays: number;
  rooms: QuoteRoom[];
  totals: {
    walls: number;
    ceiling: number;
    wood: number;
    iron: number;
    materials: number;
    labor: number;
    profit: number;
    grandTotal: number;
  };
  createdAt: string;
}

export interface InvoiceDoc {
  id: string;
  number: string;
  type: 'quote' | 'invoice';
  workshopId?: string;
  quoteId?: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  clientAddress: string;
  workshopType: WorkshopType;
  durationText: string;
  lines: Array<{ label: string; detail: string; amount: number }>;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentDate?: string;
  note?: string;
  createdAt: string;
}

export interface PhotoItem {
  id: string;
  workshopId: string;
  workshopTitle: string;
  room: string;
  stage: 'before' | 'during' | 'after';
  category: 'painting' | 'decor' | 'marble' | 'wood' | 'iron' | 'other';
  url: string;
  caption: string;
  isPrivate: boolean;
  takenAt: string;
}

export interface ActivityLog {
  id: string;
  action: 'create' | 'update' | 'delete' | 'archive' | 'restore' | 'settle' | 'security' | 'backup';
  entity: string;
  summary: string;
  timestamp: string;
}

export interface AlertPrefs {
  inApp: boolean;
  whatsapp: boolean;
  email: boolean;
  fromHour: number;
  toHour: number;
  notifyLowStock: boolean;
  notifyUnpaid: boolean;
  notifyTomorrow: boolean;
  notifyWorkerPay: boolean;
  notifyOneYearClient: boolean;
}

export interface QuoteRates {
  wallSimple: number;
  wallJotun: number;
  wallDecorWood: number;
  wallDecorMarble: number;
  wallDecorStone: number;
  wallStucco: number;
  wallWallpaper: number;
  ceilingSimple: number;
  ceilingJotun: number;
  woodUnit: number;
  ironUnit: number;
  materialMultiplier: number; // fraction added when labor_materials
  defaultProfitPercent: number;
}

export interface CompanySettings {
  companyName: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  logoUrl: string;
  dateFormat: 'DD/MM/YYYY' | 'YYYY-MM-DD';
  defaultDailyRate: number;
  defaultHourlyRate: number;
  customExpenseCategories: string[];
  customServiceTypes: string[];
  pinEnabled: boolean;
  pinCode: string; // 4 or 6 digits
  autoLockMinutes: 0 | 1 | 5;
  confirmBeforeDelete: boolean;
  backupFrequency: 'manual' | 'daily' | 'weekly' | 'monthly';
  lastBackupAt?: string;
}

export interface AppData {
  workshops: Workshop[];
  expenses: Expense[];
  workers: Worker[];
  timeEntries: TimeEntry[];
  advances: Advance[];
  stockItems: StockItem[];
  stockPurchases: StockPurchase[];
  materialUsages: WorkshopMaterialUsage[];
  drogueries: Droguerie[];
  drogueriePayments: DrogueriePayment[];
  clients: Client[];
  quotes: QuoteEstimate[];
  invoices: InvoiceDoc[];
  photos: PhotoItem[];
  logs: ActivityLog[];
  settings: CompanySettings;
  rates: QuoteRates;
  alertPrefs: AlertPrefs;
  reminders: Array<{ id: string; text: string; date: string; done: boolean }>;
}

export type NavTab =
  | 'dashboard'
  | 'workshops'
  | 'workshop_detail'
  | 'expenses'
  | 'workers'
  | 'timers'
  | 'settlements'
  | 'quotes'
  | 'invoices'
  | 'clients'
  | 'inventory'
  | 'drogueries'
  | 'calendar'
  | 'gallery'
  | 'logs'
  | 'alerts'
  | 'settings';

export interface AIProposedAction {
  type:
    | 'add_expense'
    | 'add_advance'
    | 'start_timer'
    | 'stop_timer'
    | 'buy_stock'
    | 'add_workshop'
    | 'add_workshop_note'
    | 'add_reminder'
    | 'none';
  label: string;
  payload: Record<string, string | number | boolean | undefined>;
}

export type UserRole = 'owner' | 'worker';

export interface AICard {
  label: string;
  value: string;
  tone?: 'default' | 'good' | 'warn' | 'bad';
}

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  replyLang?: LanguageCode;
  cards?: AICard[];
  sourceLabel?: string;
  isGeneralAdvice?: boolean;
  proposedAction?: AIProposedAction;
  executed?: boolean;
}

