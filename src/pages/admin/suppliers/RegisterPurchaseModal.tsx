import { useState, useEffect, useMemo } from 'react';
import {
  X,
  FileText,
  FolderOpen,
  Plus,
  Trash2,
  CheckCircle2,
  CreditCard,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  Supplier,
  SupplierPaymentTerm,
} from '../../../services/supplier.service';
import {
  InventoryService,
  type SupplierDeliveryStatus,
  type SupplierPaymentStatus,
} from '../../../services/inventory.service';
import type { Product } from '../../../types/product';

interface RegisterPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  suppliers: Supplier[];
  catalogProducts: Product[];
  preselectedSupplierId?: string;
  preselectedFolderId?: string;
  onSuccess: () => void;
}

interface PurchaseLineItem {
  sku: string;
  quantity: number | '';
  unit_cost: number | '';
}

function addDaysToIso(baseDateStr: string, days: number): string {
  const d = new Date(`${baseDateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return baseDateStr;
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export const RegisterPurchaseModal = ({
  isOpen,
  onClose,
  suppliers,
  catalogProducts,
  preselectedSupplierId = '',
  preselectedFolderId = '',
  onSuccess,
}: RegisterPurchaseModalProps) => {
  const todayIso = new Date().toISOString().split('T')[0];

  const [supplierId, setSupplierId] = useState(preselectedSupplierId);
  const [folderId, setFolderId] = useState(preselectedFolderId);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIso);
  const [deliveryStatus, setDeliveryStatus] =
    useState<SupplierDeliveryStatus>('DELIVERED');
  const [deliveryDate, setDeliveryDate] = useState(todayIso);
  const [paymentTerm, setPaymentTerm] = useState<SupplierPaymentTerm>('DAYS_30');
  const [paymentStatus, setPaymentStatus] = useState<SupplierPaymentStatus>('PENDING');
  const [paymentDueDate, setPaymentDueDate] = useState(addDaysToIso(todayIso, 30));
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [notes, setNotes] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [items, setItems] = useState<PurchaseLineItem[]>([
    { sku: '', quantity: '', unit_cost: '' },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || null,
    [suppliers, supplierId]
  );

  const selectedFolder = useMemo(
    () => selectedSupplier?.folders.find((f) => f.id === folderId) || null,
    [selectedSupplier, folderId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setSupplierId(preselectedSupplierId);
    setFolderId(preselectedFolderId);
    setInvoiceNumber('');
    setPurchaseDate(todayIso);
    setDeliveryStatus('DELIVERED');
    setDeliveryDate(todayIso);
    setNotes('');
    setPdfFile(null);
    setItems([{ sku: '', quantity: '', unit_cost: '' }]);

    const initialSup = suppliers.find((s) => s.id === preselectedSupplierId);
    if (initialSup) {
      const term = initialSup.default_payment_term || 'DAYS_30';
      setPaymentTerm(term);
      if (term === 'ADVANCE') {
        setPaymentStatus('PAID');
        setPaymentDate(todayIso);
        setPaymentDueDate(todayIso);
      } else {
        setPaymentStatus('PENDING');
        setPaymentDueDate(addDaysToIso(todayIso, initialSup.default_credit_days ?? 30));
      }
    } else {
      setPaymentTerm('DAYS_30');
      setPaymentStatus('PENDING');
      setPaymentDueDate(addDaysToIso(todayIso, 30));
    }
  }, [isOpen, preselectedSupplierId, preselectedFolderId, suppliers, todayIso]);

  const handleSupplierChange = (newSupId: string) => {
    setSupplierId(newSupId);
    setFolderId('');
    const sup = suppliers.find((s) => s.id === newSupId);
    if (sup) {
      const term = sup.default_payment_term || 'DAYS_30';
      setPaymentTerm(term);
      if (term === 'ADVANCE') {
        setPaymentStatus('PAID');
        setPaymentDate(purchaseDate);
        setPaymentDueDate(purchaseDate);
      } else {
        setPaymentStatus('PENDING');
        setPaymentDueDate(addDaysToIso(purchaseDate, sup.default_credit_days ?? 30));
      }
    }
  };

  const handlePaymentTermChange = (term: SupplierPaymentTerm) => {
    setPaymentTerm(term);
    if (term === 'ADVANCE') {
      setPaymentStatus('PAID');
      setPaymentDate(purchaseDate);
      setPaymentDueDate(purchaseDate);
    } else if (term === 'CASH_ON_DELIVERY') {
      setPaymentDueDate(deliveryDate || purchaseDate);
    } else if (term === 'DAYS_15') {
      setPaymentStatus('PENDING');
      setPaymentDueDate(addDaysToIso(purchaseDate, 15));
    } else if (term === 'DAYS_30') {
      setPaymentStatus('PENDING');
      setPaymentDueDate(addDaysToIso(purchaseDate, 30));
    } else if (term === 'DAYS_60') {
      setPaymentStatus('PENDING');
      setPaymentDueDate(addDaysToIso(purchaseDate, 60));
    }
  };

  const sortedProducts = useMemo(() => {
    if (!selectedFolder) return catalogProducts;
    const folderSkus = new Set(selectedFolder.products.map((p) => p.sku));
    const inFolder = catalogProducts.filter((p) => folderSkus.has(p.sku));
    const others = catalogProducts.filter((p) => !folderSkus.has(p.sku));
    return [...inFolder, ...others];
  }, [catalogProducts, selectedFolder]);

  const handleSelectSku = (index: number, sku: string) => {
    const prod = catalogProducts.find((p) => p.sku === sku);
    const updated = [...items];
    updated[index] = {
      ...updated[index],
      sku,
      unit_cost: prod ? Number(prod.purchase_cost || 0) : '',
    };
    setItems(updated);
  };

  const totalPurchaseAmount = items.reduce((acc, item) => {
    const qty = typeof item.quantity === 'number' ? item.quantity : 0;
    const cost = typeof item.unit_cost === 'number' ? item.unit_cost : 0;
    return acc + qty * cost;
  }, 0);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!supplierId) {
      toast.warning('Seleccioná un proveedor.');
      return;
    }

    const validItems = items.filter((i) => i.sku && Number(i.quantity) > 0);
    if (validItems.length === 0) {
      toast.warning('Agregá al menos un producto con cantidad válida.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await InventoryService.processRestock({
        supplier_id: supplierId,
        folder_id: folderId || undefined,
        invoice_number: invoiceNumber.trim() || undefined,
        reference_document: invoiceNumber.trim() || undefined,
        purchase_date: new Date(`${purchaseDate}T12:00:00`).toISOString(),
        delivery_status: deliveryStatus,
        delivery_date: deliveryDate
          ? new Date(`${deliveryDate}T12:00:00`).toISOString()
          : undefined,
        payment_term: paymentTerm,
        payment_status: paymentStatus,
        payment_due_date: paymentDueDate
          ? new Date(`${paymentDueDate}T12:00:00`).toISOString()
          : undefined,
        payment_date:
          paymentStatus === 'PAID' && paymentDate
            ? new Date(`${paymentDate}T12:00:00`).toISOString()
            : undefined,
        notes: notes.trim() || undefined,
        items: validItems.map((i) => ({
          sku: i.sku,
          quantity: Number(i.quantity),
          unit_cost: typeof i.unit_cost === 'number' ? i.unit_cost : 0,
        })),
      });

      if (pdfFile && res?.purchase_id) {
        try {
          await InventoryService.uploadDocument(res.purchase_id, pdfFile);
        } catch (uploadErr: any) {
          toast.warning(
            uploadErr?.response?.data?.error ||
              'La compra se registró, pero no se pudo adjuntar el PDF. Podés subirlo desde el historial.'
          );
          onSuccess();
          onClose();
          return;
        }
      }

      toast.success(res.message || 'Compra registrada correctamente.');
      onSuccess();
      onClose();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || 'Error al registrar la compra.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const folderSkusSet = new Set(selectedFolder?.products.map((p) => p.sku) || []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Registrar Compra / Ingreso de Proveedor
              </h3>
              <p className="text-xs text-slate-600">
                Vinculá la factura a una carpeta, auditá plazos de pago y actualizá el stock.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 p-1.5 rounded-lg hover:bg-slate-200/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Proveedor *
              </label>
              <select
                required
                value={supplierId}
                onChange={(e) => handleSupplierChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Seleccionar proveedor...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 items-center gap-1">
                <FolderOpen className="w-3.5 h-3.5 text-indigo-600" />
                Carpeta del Proveedor
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                disabled={!selectedSupplier}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
              >
                <option value="">Sin carpeta específica / General</option>
                {selectedSupplier?.folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} {f.brands ? `(${f.brands})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                N° Factura / Remito
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Ej. FC-A 0004-00018492"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm font-mono outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div className="space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-indigo-600" />
                Datos de entrega
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Estado de entrega
                  </label>
                  <select
                    value={deliveryStatus}
                    onChange={(e) =>
                      setDeliveryStatus(e.target.value as SupplierDeliveryStatus)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold outline-none"
                  >
                    <option value="DELIVERED">Recibido</option>
                    <option value="PENDING">Pendiente de entrega</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {deliveryStatus === 'DELIVERED'
                      ? 'Fecha de recepción'
                      : 'Fecha estimada entrega'}
                  </label>
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                Condición de Pago
              </p>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Modalidad
                  </label>
                  <select
                    value={paymentTerm}
                    onChange={(e) =>
                      handlePaymentTermChange(e.target.value as SupplierPaymentTerm)
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-semibold outline-none"
                  >
                    <option value="ADVANCE">Anticipado</option>
                    <option value="CASH_ON_DELIVERY">Contra entrega</option>
                    <option value="DAYS_15">A 15 días</option>
                    <option value="DAYS_30">A 30 días</option>
                    <option value="DAYS_60">A 60 días</option>
                    <option value="CUSTOM">Otro plazo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Estado pago
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) =>
                      setPaymentStatus(e.target.value as SupplierPaymentStatus)
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold outline-none"
                  >
                    <option value="PAID">Pagado</option>
                    <option value="PENDING">Pendiente</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {paymentStatus === 'PAID' ? 'Fecha de pago' : 'Vencimiento'}
                  </label>
                  <input
                    type="date"
                    value={paymentStatus === 'PAID' ? paymentDate : paymentDueDate}
                    onChange={(e) =>
                      paymentStatus === 'PAID'
                        ? setPaymentDate(e.target.value)
                        : setPaymentDueDate(e.target.value)
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  Detalle de Productos y Costos
                </h4>
                {selectedFolder && (
                  <p className="text-[11px] text-indigo-700 font-semibold">
                    Mostrando primero los productos de "{selectedFolder.name}".
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  setItems([...items, { sku: '', quantity: '', unit_cost: '' }])
                }
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar fila
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Producto</th>
                    <th className="py-2.5 px-3 w-28 text-center">Cantidad</th>
                    <th className="py-2.5 px-3 w-36 text-right">Costo Unit. ($)</th>
                    <th className="py-2.5 px-3 w-36 text-right">Subtotal</th>
                    <th className="py-2.5 px-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {items.map((item, idx) => {
                    const subtotal =
                      (typeof item.quantity === 'number' ? item.quantity : 0) *
                      (typeof item.unit_cost === 'number' ? item.unit_cost : 0);

                    return (
                      <tr key={idx}>
                        <td className="p-2.5">
                          <select
                            required
                            value={item.sku}
                            onChange={(e) => handleSelectSku(idx, e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-medium outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="">Seleccionar producto...</option>
                            {sortedProducts.map((p) => (
                              <option key={p.id} value={p.sku}>
                                {folderSkusSet.has(p.sku) ? '★ ' : ''}[{p.sku}] {p.name} (Stock:{' '}
                                {p.physical_stock})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min="1"
                            required
                            value={item.quantity}
                            onChange={(e) => {
                              const copy = [...items];
                              copy[idx].quantity =
                                e.target.value === '' ? '' : parseInt(e.target.value, 10);
                              setItems(copy);
                            }}
                            placeholder="0"
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-slate-900 text-xs font-bold text-center outline-none"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unit_cost}
                            onChange={(e) => {
                              const copy = [...items];
                              copy[idx].unit_cost =
                                e.target.value === '' ? '' : parseFloat(e.target.value);
                              setItems(copy);
                            }}
                            placeholder="0.00"
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-slate-900 text-xs font-mono text-right outline-none"
                          />
                        </td>
                        <td className="p-2.5 text-right font-mono text-xs font-bold text-slate-900">
                          ${subtotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            disabled={items.length === 1}
                            onClick={() => setItems(items.filter((_, i) => i !== idx))}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center pt-1">
            <div className="md:col-span-2 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Factura / Remito en PDF (Opcional, máx. 10 MB)
                </label>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file && file.type !== 'application/pdf') {
                      toast.error('Solo se admiten archivos PDF.');
                      e.target.value = '';
                      return;
                    }
                    if (file && file.size > 10 * 1024 * 1024) {
                      toast.error('El archivo PDF no debe superar los 10 MB.');
                      e.target.value = '';
                      return;
                    }
                    setPdfFile(file);
                  }}
                  className="w-full text-xs text-slate-700 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 border border-slate-300 rounded-xl p-1 bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notas de auditoría (Opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Pagado por transferencia Banco Nación, entrega en depósito central..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-slate-900 text-xs outline-none"
                />
              </div>
            </div>

            <div className="bg-slate-900 text-white rounded-2xl p-4 text-right self-stretch flex flex-col justify-center">
              <span className="text-[11px] uppercase tracking-wider text-slate-300 block">
                Total Factura / Compra
              </span>
              <span className="text-xl font-extrabold font-mono mt-1">
                ${totalPurchaseAmount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Procesando...' : 'Registrar Compra'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};