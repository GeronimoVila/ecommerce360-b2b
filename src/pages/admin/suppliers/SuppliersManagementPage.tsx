import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Truck,
  FolderOpen,
  Plus,
  Search,
  Phone,
  FileText,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Edit3,
  Trash2,
  ChevronDown,
  ChevronUp,
  Package,
  CreditCard,
  Building2,
  X,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  SupplierService,
  type Supplier,
  type SupplierFolder,
  type SupplierPaymentTerm,
} from '../../../services/supplier.service';
import {
  InventoryService,
  type SupplierPurchaseRecord,
  type SupplierPaymentStatus,
  type SupplierDeliveryStatus,
} from '../../../services/inventory.service';
import { ProductService } from '../../../services/product.service';
import type { Product } from '../../../types/product';
import { QuickProviderModal } from '../inventory/QuickProviderModal';
import { SupplierFolderModal } from './SupplierFolderModal';
import { RegisterPurchaseModal } from './RegisterPurchaseModal';

const PAYMENT_TERM_LABELS: Record<SupplierPaymentTerm, string> = {
  ADVANCE: 'Pago Anticipado',
  CASH_ON_DELIVERY: 'Contra entrega',
  DAYS_15: 'A 15 días',
  DAYS_30: 'A 30 días',
  DAYS_60: 'A 60 días',
  CUSTOM: 'Plazo personalizado',
};

const FOLDER_BADGE_COLORS: Record<string, string> = {
  indigo: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  sky: 'bg-sky-50 text-sky-900 border-sky-200',
  emerald: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  amber: 'bg-amber-50 text-amber-900 border-amber-200',
  rose: 'bg-rose-50 text-rose-900 border-rose-200',
};

type PendingConfirmAction =
  | { type: 'DELETE_FOLDER'; folder: SupplierFolder }
  | { type: 'CONFIRM_DELIVERY'; purchase: SupplierPurchaseRecord }
  | { type: 'MARK_PAID'; purchase: SupplierPurchaseRecord };

function formatDateAr(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatMoney(amount: number): string {
  return `$${Number(amount || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const SuppliersManagementPage = () => {
  const [activeTab, setActiveTab] = useState<'FOLDERS' | 'PURCHASES'>('FOLDERS');

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<SupplierPurchaseRecord[]>([]);
  const [purchaseKpis, setPurchaseKpis] = useState({
    month_total: 0,
    pending_payable_amount: 0,
    overdue_count: 0,
    pending_deliveries_count: 0,
  });

  const [isLoading, setIsLoading] = useState(true);

  const [folderSearch, setFolderSearch] = useState('');
  const [expandedFolderId, setExpandedFolderId] = useState<string | null>(null);

  const [purchaseSupplierFilter, setPurchaseSupplierFilter] = useState('');
  const [purchasePaymentFilter, setPurchasePaymentFilter] = useState<
    SupplierPaymentStatus | ''
  >('');
  const [purchaseDeliveryFilter, setPurchaseDeliveryFilter] = useState<
    SupplierDeliveryStatus | ''
  >('');
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [expandedPurchaseId, setExpandedPurchaseId] = useState<string | null>(null);

  const [isProviderModalOpen, setIsProviderModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

  const [folderModalState, setFolderModalState] = useState<{
    isOpen: boolean;
    supplier: Supplier | null;
    folder: SupplierFolder | null;
  }>({ isOpen: false, supplier: null, folder: null });

  const [purchaseModalState, setPurchaseModalState] = useState<{
    isOpen: boolean;
    supplierId: string;
    folderId: string;
  }>({ isOpen: false, supplierId: '', folderId: '' });

  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(null);
  const [isConfirmingAction, setIsConfirmingAction] = useState(false);

  const [previewPdfPurchase, setPreviewPdfPurchase] =
    useState<SupplierPurchaseRecord | null>(null);
  const [uploadingPdfId, setUploadingPdfId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [suppliersRes, productsRes, purchasesRes] = await Promise.all([
        SupplierService.getAll(),
        ProductService.getAdminCatalog('simple'),
        InventoryService.getHistory({
          supplier_id: purchaseSupplierFilter || undefined,
          payment_status: purchasePaymentFilter,
          delivery_status: purchaseDeliveryFilter,
          search: purchaseSearch || undefined,
        }),
      ]);

      setSuppliers(suppliersRes);
      setCatalogProducts(productsRes.filter((p) => p.is_active && !p.is_combo));
      setPurchases(purchasesRes.data);
      setPurchaseKpis(purchasesRes.kpis);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error || 'Error cargando información de proveedores.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    purchaseSupplierFilter,
    purchasePaymentFilter,
    purchaseDeliveryFilter,
    purchaseSearch,
  ]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredSuppliers = useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    if (!q) return suppliers;

    return suppliers
      .map((supplier) => {
        const supplierMatches =
          supplier.name.toLowerCase().includes(q) ||
          (supplier.contact_name || '').toLowerCase().includes(q) ||
          (supplier.tax_id || '').toLowerCase().includes(q);

        const matchingFolders = supplier.folders.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            (f.brands || '').toLowerCase().includes(q) ||
            (f.description || '').toLowerCase().includes(q) ||
            f.products.some(
              (p) =>
                p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
            )
        );

        if (supplierMatches) return supplier;
        if (matchingFolders.length > 0) {
          return { ...supplier, folders: matchingFolders };
        }
        return null;
      })
      .filter((s): s is Supplier => s !== null);
  }, [suppliers, folderSearch]);

  const totalFoldersCount = useMemo(
    () => suppliers.reduce((acc, s) => acc + s.folders.length, 0),
    [suppliers]
  );

  const handleExecuteConfirmedAction = async () => {
    if (!confirmAction) return;
    setIsConfirmingAction(true);

    try {
      if (confirmAction.type === 'DELETE_FOLDER') {
        await SupplierService.deleteFolder(confirmAction.folder.id);
        toast.success(`Carpeta "${confirmAction.folder.name}" eliminada.`);
      } else if (confirmAction.type === 'CONFIRM_DELIVERY') {
        const res = await InventoryService.confirmDelivery(confirmAction.purchase.id);
        toast.success(res.message);
      } else if (confirmAction.type === 'MARK_PAID') {
        const res = await InventoryService.markAsPaid(confirmAction.purchase.id);
        toast.success(res.message);
      }

      setConfirmAction(null);
      await loadAll();
    } catch (error: any) {
      const fallbackMsg =
        confirmAction.type === 'DELETE_FOLDER'
          ? 'No se pudo eliminar la carpeta.'
          : confirmAction.type === 'CONFIRM_DELIVERY'
          ? 'Error al confirmar recepción.'
          : 'Error al registrar el pago.';
      toast.error(error?.response?.data?.error || fallbackMsg);
    } finally {
      setIsConfirmingAction(false);
    }
  };

  const handleQuickAttachPdf = async (purchaseId: string, file?: File) => {
    if (!file) return;
    if (file.type !== 'application/pdf') {
      toast.error('Solo se permiten archivos PDF.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('El archivo PDF no debe superar los 10 MB.');
      return;
    }

    setUploadingPdfId(purchaseId);
    try {
      await InventoryService.uploadDocument(purchaseId, file);
      toast.success('Comprobante PDF adjuntado correctamente.');
      await loadAll();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || 'Error al subir el PDF.');
    } finally {
      setUploadingPdfId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Truck className="w-7 h-7 text-indigo-600" />
            <span>Proveedores, Carpetas y Auditoría de Compras</span>
          </h1>
          <p className="text-sm text-slate-700 mt-1">
            Organizá las carpetas de productos que trae cada proveedor, cargá mercadería y
            auditá facturas, entregas y plazos de pago.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setEditingSupplier(null);
              setIsProviderModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Building2 className="w-4 h-4 text-indigo-600" />
            <span>+ Nuevo Proveedor</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPurchaseModalState({ isOpen: true, supplierId: '', folderId: '' })
            }
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Compra / Factura</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col justify-between min-h-22">
          <p className="text-xs font-semibold text-slate-700">
            Proveedores y Carpetas
          </p>
          <p className="text-xl font-extrabold text-slate-950 mt-1">
            {suppliers.length}{' '}
            <span className="text-xs font-bold text-indigo-700">
              ({totalFoldersCount} carpetas)
            </span>
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col justify-between min-h-22">
          <p className="text-xs font-semibold text-slate-700">Compras del Mes</p>
          <p className="text-xl font-extrabold text-slate-950 font-mono mt-1">
            {formatMoney(purchaseKpis.month_total)}
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col justify-between min-h-22">
          <p className="text-xs font-semibold text-slate-700">
            Cuentas por Pagar (Plazo)
          </p>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <p className="text-xl font-extrabold text-amber-800 font-mono">
              {formatMoney(purchaseKpis.pending_payable_amount)}
            </p>
            {purchaseKpis.overdue_count > 0 && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                {purchaseKpis.overdue_count} vencidas
              </span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col justify-between min-h-22">
          <p className="text-xs font-semibold text-slate-700">
            Entregas Pendientes de Recibir
          </p>
          <p className="text-xl font-extrabold text-sky-800 mt-1">
            {purchaseKpis.pending_deliveries_count} pedidos
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('FOLDERS')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all ${
            activeTab === 'FOLDERS'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <FolderOpen className="w-4 h-4" />
          <span>Proveedores y Carpetas ({suppliers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('PURCHASES')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all ${
            activeTab === 'PURCHASES'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Historial y Auditoría de Compras ({purchases.length})</span>
        </button>
      </div>

      {activeTab === 'FOLDERS' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={folderSearch}
                onChange={(e) => setFolderSearch(e.target.value)}
                placeholder="Comparar carpetas: buscá por producto (ej. Heladera), marca (Samsung), carpeta o proveedor..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-700">
              Cargando proveedores y carpetas...
            </div>
          ) : filteredSuppliers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
              <FolderOpen className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-base font-bold text-slate-900">
                No se encontraron proveedores ni carpetas
              </p>
              <p className="text-xs text-slate-600">
                Creá un proveedor y asignale sus carpetas (ej. Heladeras, Lavarropas, Hornos).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredSuppliers.map((supplier) => (
                <div
                  key={supplier.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-extrabold text-slate-950">
                            {supplier.name}
                          </h2>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                            {PAYMENT_TERM_LABELS[supplier.default_payment_term]}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 mt-1">
                          {supplier.tax_id && (
                            <span className="font-mono">CUIT: {supplier.tax_id}</span>
                          )}
                          {supplier.contact_name && (
                            <span>
                              Viajante: <strong>{supplier.contact_name}</strong>
                            </span>
                          )}
                          {supplier.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-500" />
                              {supplier.phone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSupplier(supplier);
                            setIsProviderModalOpen(true);
                          }}
                          title="Editar proveedor"
                          className="p-2 rounded-xl text-slate-600 hover:text-slate-950 hover:bg-slate-100"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {supplier.notes && (
                      <p className="text-xs text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                        {supplier.notes}
                      </p>
                    )}

                    <div className="pt-2 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          Carpetas asignadas ({supplier.folders.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFolderModalState({
                              isOpen: true,
                              supplier,
                              folder: null,
                            })
                          }
                          className="text-xs font-bold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Nueva carpeta
                        </button>
                      </div>

                      {supplier.folders.length === 0 ? (
                        <div className="p-4 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-600">
                          Este proveedor todavía no tiene carpetas cargadas.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {supplier.folders.map((folder) => {
                            const isFolderOpen = expandedFolderId === folder.id;
                            const badgeStyle =
                              FOLDER_BADGE_COLORS[folder.color || 'indigo'] ||
                              FOLDER_BADGE_COLORS.indigo;

                            return (
                              <div
                                key={folder.id}
                                className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden"
                              >
                                <div className="p-3 flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedFolderId(isFolderOpen ? null : folder.id)
                                    }
                                    className="flex-1 text-left flex items-center gap-2.5 min-w-0"
                                  >
                                    <span
                                      className={`px-2.5 py-1 rounded-lg border text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 ${badgeStyle}`}
                                    >
                                      <FolderOpen className="w-3.5 h-3.5" />
                                      {folder.name}
                                    </span>
                                    <div className="min-w-0">
                                      {folder.brands && (
                                        <p className="text-xs font-bold text-slate-900 truncate">
                                          {folder.brands}
                                        </p>
                                      )}
                                      <p className="text-[11px] text-slate-600">
                                        {folder.products_count} productos vinculados
                                      </p>
                                    </div>
                                  </button>

                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPurchaseModalState({
                                          isOpen: true,
                                          supplierId: supplier.id,
                                          folderId: folder.id,
                                        })
                                      }
                                      title="Cargar compra de esta carpeta"
                                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold"
                                    >
                                      + Compra
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFolderModalState({
                                          isOpen: true,
                                          supplier,
                                          folder,
                                        })
                                      }
                                      title="Editar carpeta"
                                      className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200/70"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmAction({
                                          type: 'DELETE_FOLDER',
                                          folder,
                                        })
                                      }
                                      title="Eliminar carpeta"
                                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedFolderId(
                                          isFolderOpen ? null : folder.id
                                        )
                                      }
                                      className="p-1.5 rounded-lg text-slate-600"
                                    >
                                      {isFolderOpen ? (
                                        <ChevronUp className="w-4 h-4" />
                                      ) : (
                                        <ChevronDown className="w-4 h-4" />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {isFolderOpen && (
                                  <div className="px-3 pb-3 pt-1 border-t border-slate-200/80 bg-white space-y-2">
                                    {folder.description && (
                                      <p className="text-xs text-slate-700 italic">
                                        {folder.description}
                                      </p>
                                    )}
                                    {folder.products.length === 0 ? (
                                      <p className="text-xs text-slate-500">
                                        Sin productos asociados todavía.
                                      </p>
                                    ) : (
                                      <div className="divide-y divide-slate-100">
                                        {folder.products.map((fp) => (
                                          <div
                                            key={fp.product_id}
                                            className="py-1.5 flex items-center justify-between text-xs gap-2"
                                          >
                                            <span className="font-semibold text-slate-900 truncate">
                                              [{fp.sku}] {fp.name}
                                            </span>
                                            <span className="text-slate-700 font-mono shrink-0">
                                              Stock: <strong>{fp.physical_stock}</strong> ·
                                              Costo: {formatMoney(fp.purchase_cost)}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3 text-slate-700">
                      <span>
                        Última compra:{' '}
                        <strong>
                          {formatDateAr(supplier.stats?.last_purchase_date || null)}
                        </strong>
                      </span>
                      {(supplier.stats?.pending_debt || 0) > 0 && (
                        <span className="font-bold text-amber-800">
                          Saldo pendiente: {formatMoney(supplier.stats!.pending_debt)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setPurchaseModalState({
                          isOpen: true,
                          supplierId: supplier.id,
                          folderId: '',
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Cargar Compra
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'PURCHASES' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={purchaseSearch}
                onChange={(e) => setPurchaseSearch(e.target.value)}
                placeholder="Buscar por N° factura, proveedor o carpeta..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <select
              value={purchaseSupplierFilter}
              onChange={(e) => setPurchaseSupplierFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-medium outline-none"
            >
              <option value="">Todos los proveedores</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={purchasePaymentFilter}
              onChange={(e) =>
                setPurchasePaymentFilter(e.target.value as SupplierPaymentStatus | '')
              }
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-medium outline-none"
            >
              <option value="">Estado de pago: Todos</option>
              <option value="PENDING">Pendiente / A plazo</option>
              <option value="PAID">Pagado</option>
            </select>

            <select
              value={purchaseDeliveryFilter}
              onChange={(e) =>
                setPurchaseDeliveryFilter(e.target.value as SupplierDeliveryStatus | '')
              }
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-medium outline-none"
            >
              <option value="">Entrega: Todas</option>
              <option value="DELIVERED">Recibido en stock</option>
              <option value="PENDING">Pendiente de entrega</option>
            </select>
          </div>

          {purchases.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-base font-bold text-slate-900">
                No hay compras registradas con estos filtros
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {purchases.map((p) => {
                const isOpen = expandedPurchaseId === p.id;
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                  >
                    <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-950">
                            Factura: {p.invoice_number}
                          </span>
                          <span className="text-sm font-extrabold text-slate-900">
                            {p.provider}
                          </span>
                          {p.folder && (
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-200 inline-flex items-center gap-1">
                              <FolderOpen className="w-3 h-3" />
                              {p.folder.name}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-500" />
                            Compra: <strong>{formatDateAr(p.purchase_date)}</strong>
                          </span>

                          <span className="inline-flex items-center gap-1">
                            <Truck className="w-3.5 h-3.5 text-slate-500" />
                            Entrega:{' '}
                            {p.delivery_status === 'DELIVERED' ? (
                              <strong className="text-emerald-800">
                                Recibido ({formatDateAr(p.delivery_date)})
                              </strong>
                            ) : (
                              <strong className="text-sky-800">
                                Pendiente ({formatDateAr(p.delivery_date)})
                              </strong>
                            )}
                          </span>

                          <span className="inline-flex items-center gap-1">
                            <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                            {PAYMENT_TERM_LABELS[p.payment_term]} ·{' '}
                            {p.payment_status === 'PAID'
                              ? `Pagado (${formatDateAr(p.payment_date)})`
                              : `Vence: ${formatDateAr(p.payment_due_date)}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 justify-between lg:justify-end">
                        {p.payment_status === 'PAID' ? (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-200 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Pagado
                          </span>
                        ) : p.payment_status === 'OVERDUE' ? (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-900 border border-rose-200 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" /> Pago vencido
                          </span>
                        ) : (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200 inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> Pago pendiente
                          </span>
                        )}

                        <span className="text-base font-extrabold font-mono text-slate-950 px-2">
                          {formatMoney(p.total_amount)}
                        </span>

                        {p.document_url ? (
                          <button
                            type="button"
                            onClick={() => setPreviewPdfPurchase(p)}
                            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Ver PDF</span>
                          </button>
                        ) : (
                          <label className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                            <Upload className="w-3.5 h-3.5 text-slate-600" />
                            <span>
                              {uploadingPdfId === p.id ? 'Subiendo...' : 'Adjuntar PDF'}
                            </span>
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              disabled={uploadingPdfId === p.id}
                              onChange={(e) => {
                                handleQuickAttachPdf(p.id, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                        )}

                        {p.delivery_status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                type: 'CONFIRM_DELIVERY',
                                purchase: p,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
                          >
                            Confirmar Recepción (+Stock)
                          </button>
                        )}

                        {p.payment_status !== 'PAID' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                type: 'MARK_PAID',
                                purchase: p,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                          >
                            Marcar Pagado
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedPurchaseId(isOpen ? null : p.id)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Package className="w-3.5 h-3.5" />
                          <span>{p.total_units} u.</span>
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="px-5 pb-4 pt-3 bg-slate-50 border-t border-slate-200 space-y-2">
                        {p.notes && (
                          <p className="text-xs text-slate-700">
                            <strong>Notas:</strong> {p.notes}
                          </p>
                        )}
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-600 uppercase text-[10px]">
                                <th className="py-2">SKU</th>
                                <th className="py-2">Producto</th>
                                <th className="py-2 text-center">Cant.</th>
                                <th className="py-2 text-right">Costo Unit.</th>
                                <th className="py-2 text-right">Subtotal</th>
                                <th className="py-2 text-right">Impacto Stock</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/70 text-slate-900">
                              {p.details.map((d, idx) => (
                                <tr key={idx}>
                                  <td className="py-2 font-mono font-bold">{d.sku}</td>
                                  <td className="py-2 font-semibold">{d.name}</td>
                                  <td className="py-2 text-center font-bold">
                                    +{d.quantity_added}
                                  </td>
                                  <td className="py-2 text-right font-mono">
                                    {formatMoney(d.unit_cost)}
                                  </td>
                                  <td className="py-2 text-right font-mono font-bold">
                                    {formatMoney(d.subtotal)}
                                  </td>
                                  <td className="py-2 text-right font-mono text-emerald-800 font-bold">
                                    {d.stock_transition}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <QuickProviderModal
        isOpen={isProviderModalOpen}
        onClose={() => {
          setIsProviderModalOpen(false);
          setEditingSupplier(null);
        }}
        initialSupplier={editingSupplier}
        onSuccess={() => loadAll()}
      />

      <SupplierFolderModal
        isOpen={folderModalState.isOpen}
        onClose={() =>
          setFolderModalState({ isOpen: false, supplier: null, folder: null })
        }
        supplier={folderModalState.supplier}
        folder={folderModalState.folder}
        catalogProducts={catalogProducts}
        onSuccess={() => loadAll()}
      />

      <RegisterPurchaseModal
        isOpen={purchaseModalState.isOpen}
        onClose={() =>
          setPurchaseModalState({ isOpen: false, supplierId: '', folderId: '' })
        }
        suppliers={suppliers}
        catalogProducts={catalogProducts}
        preselectedSupplierId={purchaseModalState.supplierId}
        preselectedFolderId={purchaseModalState.folderId}
        onSuccess={() => loadAll()}
      />

      {previewPdfPurchase && previewPdfPurchase.document_url && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm text-slate-900 truncate">
                    Comprobante {previewPdfPurchase.invoice_number} —{' '}
                    {previewPdfPurchase.provider}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Fecha: {formatDateAr(previewPdfPurchase.purchase_date)} · Total:{' '}
                    {formatMoney(previewPdfPurchase.total_amount)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Reemplazar PDF</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      await handleQuickAttachPdf(previewPdfPurchase.id, file);
                      setPreviewPdfPurchase(null);
                    }}
                    className="hidden"
                  />
                </label>

                <a
                  href={previewPdfPurchase.document_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                >
                  Abrir / Descargar
                </a>

                <button
                  type="button"
                  onClick={() => setPreviewPdfPurchase(null)}
                  className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-200/70"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <iframe
              src={previewPdfPurchase.document_url}
              title={`Factura ${previewPdfPurchase.invoice_number}`}
              className="w-full flex-1 bg-slate-100"
            />
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
            <div
              className={`flex items-center justify-between px-6 py-4 border-b border-slate-100 ${
                confirmAction.type === 'DELETE_FOLDER'
                  ? 'bg-rose-50/70'
                  : confirmAction.type === 'CONFIRM_DELIVERY'
                  ? 'bg-sky-50/70'
                  : 'bg-emerald-50/70'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    confirmAction.type === 'DELETE_FOLDER'
                      ? 'bg-rose-100 text-rose-600'
                      : confirmAction.type === 'CONFIRM_DELIVERY'
                      ? 'bg-sky-100 text-sky-600'
                      : 'bg-emerald-100 text-emerald-600'
                  }`}
                >
                  {confirmAction.type === 'DELETE_FOLDER' ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : confirmAction.type === 'CONFIRM_DELIVERY' ? (
                    <Truck className="w-5 h-5" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                </div>
                <h3 className="font-extrabold text-base text-slate-900">
                  {confirmAction.type === 'DELETE_FOLDER'
                    ? 'Eliminar Carpeta'
                    : confirmAction.type === 'CONFIRM_DELIVERY'
                    ? 'Confirmar Recepción de Mercadería'
                    : 'Confirmar Pago de Factura'}
                </h3>
              </div>
              <button
                type="button"
                disabled={isConfirmingAction}
                onClick={() => setConfirmAction(null)}
                className="text-slate-500 hover:text-slate-900 p-1.5 rounded-lg hover:bg-slate-200/70 disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-3">
              {confirmAction.type === 'DELETE_FOLDER' && (
                <>
                  <p className="text-sm text-slate-800">
                    ¿Estás seguro de que querés eliminar la carpeta{' '}
                    <strong className="text-slate-950">
                      "{confirmAction.folder.name}"
                    </strong>
                    ?
                  </p>
                  <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                    Los productos vinculados no se borrarán del catálogo y las compras
                    ya registradas conservarán su historial contable y de stock.
                  </p>
                </>
              )}

              {confirmAction.type === 'CONFIRM_DELIVERY' && (
                <>
                  <p className="text-sm text-slate-800">
                    ¿Confirmás la recepción física de la compra{' '}
                    <strong className="text-slate-950">
                      {confirmAction.purchase.invoice_number}
                    </strong>{' '}
                    de <strong>{confirmAction.purchase.provider}</strong>?
                  </p>
                  <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                    Se sumarán{' '}
                    <strong>{confirmAction.purchase.total_units} unidades</strong> al
                    stock físico del catálogo y se recalcularán los combos afectados.
                  </p>
                </>
              )}

              {confirmAction.type === 'MARK_PAID' && (
                <>
                  <p className="text-sm text-slate-800">
                    ¿Registrar como pagada la factura{' '}
                    <strong className="text-slate-950">
                      {confirmAction.purchase.invoice_number}
                    </strong>{' '}
                    de <strong>{confirmAction.purchase.provider}</strong> por{' '}
                    <strong className="font-mono">
                      {formatMoney(confirmAction.purchase.total_amount)}
                    </strong>
                    ?
                  </p>
                  <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                    Se registrará con fecha de pago de hoy y se descontará del saldo
                    pendiente por pagar.
                  </p>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2.5 px-6 py-4 border-t border-slate-100 bg-slate-50/70">
              <button
                type="button"
                disabled={isConfirmingAction}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isConfirmingAction}
                onClick={handleExecuteConfirmedAction}
                className={`px-4 py-2.5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 ${
                  confirmAction.type === 'DELETE_FOLDER'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : confirmAction.type === 'CONFIRM_DELIVERY'
                    ? 'bg-sky-600 hover:bg-sky-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                <span>{isConfirmingAction ? 'Procesando...' : 'Confirmar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};