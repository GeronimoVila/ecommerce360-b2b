import { useState, useEffect } from 'react';
import { X, Truck } from 'lucide-react';
import {
  SupplierService,
  type Supplier,
  type SupplierPaymentTerm,
} from '../../../services/supplier.service';
import { toast } from 'sonner';

interface QuickProviderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (supplier: Supplier) => void;
  initialSupplier?: Supplier | null;
}

export const QuickProviderModal = ({
  isOpen,
  onClose,
  onSuccess,
  initialSupplier,
}: QuickProviderModalProps) => {
  const [formData, setFormData] = useState({
    name: '',
    tax_id: '',
    contact_name: '',
    email: '',
    phone: '',
    default_payment_term: 'DAYS_30' as SupplierPaymentTerm,
    default_credit_days: 30,
    notes: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialSupplier) {
      setFormData({
        name: initialSupplier.name || '',
        tax_id: initialSupplier.tax_id || '',
        contact_name: initialSupplier.contact_name || '',
        email: initialSupplier.email || '',
        phone: initialSupplier.phone || '',
        default_payment_term: initialSupplier.default_payment_term || 'DAYS_30',
        default_credit_days: initialSupplier.default_credit_days ?? 30,
        notes: initialSupplier.notes || '',
      });
    } else {
      setFormData({
        name: '',
        tax_id: '',
        contact_name: '',
        email: '',
        phone: '',
        default_payment_term: 'DAYS_30',
        default_credit_days: 30,
        notes: '',
      });
    }
  }, [initialSupplier, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const saved = initialSupplier
        ? await SupplierService.update(initialSupplier.id, formData)
        : await SupplierService.create(formData);

      onSuccess(saved);
      toast.success(
        initialSupplier
          ? `Proveedor "${saved.name}" actualizado.`
          : `Proveedor "${saved.name}" creado con éxito.`
      );
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'No se pudo guardar el proveedor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm font-sans">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-base text-slate-900">
              {initialSupplier ? 'Editar Proveedor' : 'Alta de Proveedor'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 p-1.5 rounded-lg hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Razón Social / Nombre *
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="Ej. Distribuidora Cuyo"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                CUIT (Opcional)
              </label>
              <input
                type="text"
                value={formData.tax_id}
                onChange={(e) => setFormData({ ...formData, tax_id: e.target.value })}
                className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white text-slate-900 font-mono focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="30-12345678-9"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Contacto
              </label>
              <input
                type="text"
                value={formData.contact_name}
                onChange={(e) =>
                  setFormData({ ...formData, contact_name: e.target.value })
                }
                className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="Ej. Martín Gómez"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Teléfono / WhatsApp
              </label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="+54 9 264..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Condición de Pago Habitual
              </label>
              <select
                value={formData.default_payment_term}
                onChange={(e) => {
                  const term = e.target.value as SupplierPaymentTerm;
                  const daysMap: Record<SupplierPaymentTerm, number> = {
                    ADVANCE: 0,
                    CASH_ON_DELIVERY: 0,
                    DAYS_15: 15,
                    DAYS_30: 30,
                    DAYS_60: 60,
                    CUSTOM: formData.default_credit_days,
                  };
                  setFormData({
                    ...formData,
                    default_payment_term: term,
                    default_credit_days: daysMap[term],
                  });
                }}
                className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                <option value="ADVANCE">Pago Anticipado</option>
                <option value="CASH_ON_DELIVERY">Contado contra entrega</option>
                <option value="DAYS_15">Cuenta Corriente 15 días</option>
                <option value="DAYS_30">Cuenta Corriente 30 días</option>
                <option value="DAYS_60">Cuenta Corriente 60 días</option>
                <option value="CUSTOM">Plazo personalizado</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Email
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="ventas@proveedor.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Observaciones comerciales
            </label>
            <input
              type="text"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="Ej. Visita los martes, bonificación por volumen en línea blanca..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 rounded-xl hover:bg-indigo-500 disabled:opacity-50 shadow-sm transition-all"
            >
              {isSubmitting
                ? 'Guardando...'
                : initialSupplier
                ? 'Guardar Cambios'
                : 'Crear Proveedor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};