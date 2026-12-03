import { useEffect, useState } from 'react';
import { X, PackagePlus, AlertCircle } from 'lucide-react';
import { ProductService } from '../../../services/product.service';
import { CategoryService } from '../../../services/category.service';
import { CategoryCascader } from '../../../components/admin/catalog/CategoryCascader';
import type { Product } from '../../../types/product';
import type { CategoryAttribute } from '../../../types/category';

interface QuickProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newProduct: Product) => void;
}

interface FieldErrors {
  sku?: string;
  name?: string;
  general?: string;
}

export const QuickProductModal = ({ isOpen, onClose, onSuccess }: QuickProductModalProps) => {
  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    category_id: '',
    purchase_cost: 0,
    vat_rate: 21,
    profit_margin: 30,
    commission_rate: 5,
  });

  const [categoryAttributes, setCategoryAttributes] = useState<CategoryAttribute[]>([]);
  const [attributeValues, setAttributeValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isCategoryLeaf, setIsCategoryLeaf] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!formData.category_id) {
      setCategoryAttributes([]);
      setAttributeValues({});
      return;
    }

    let cancelled = false;
    CategoryService.getAttributes(formData.category_id)
      .then((attrs) => {
        if (!cancelled) {
          setCategoryAttributes(attrs);
          setAttributeValues({});
        }
      })
      .catch(() => {
        if (!cancelled) setCategoryAttributes([]);
      });

    return () => {
      cancelled = true;
    };
  }, [formData.category_id]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type } = e.target;

    if (name === 'sku' || name === 'name') {
      setFieldErrors((prev) => ({ ...prev, [name]: undefined, general: undefined }));
    }

    setFormData((prev) => ({
      ...prev,
      [name]: type === 'number' ? (value === '' ? '' : Number(value)) : value,
    }));
  };

  const previewFinalPrice =
    Math.round(
      (Number(formData.purchase_cost) || 0) *
        (1 + (Number(formData.vat_rate) || 0) / 100) *
        (1 + (Number(formData.profit_margin) || 0) / 100) *
        (1 + (Number(formData.commission_rate) || 0) / 100) *
        100
    ) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.category_id || !isCategoryLeaf) {
      setFieldErrors({ general: 'Debes seleccionar una subcategoría final (hoja) válida.' });
      return;
    }

    for (const attr of categoryAttributes) {
      if (attr.is_required && !(attributeValues[attr.key] || '').trim()) {
        setFieldErrors({ general: `El atributo "${attr.name}" es obligatorio para esta categoría.` });
        return;
      }
    }

    setIsSubmitting(true);
    setFieldErrors({});

    const technicalSpecs = categoryAttributes
      .map((attr) => ({
        key: attr.name,
        attr_key: attr.key,
        value: (attributeValues[attr.key] || '').trim(),
      }))
      .filter((item) => item.value.length > 0);

    try {
      const payload = {
        ...formData,
        sku: formData.sku.trim().toUpperCase(),
        name: formData.name.trim(),
        technical_specs: technicalSpecs,
        purchase_cost: Number(formData.purchase_cost),
        vat_rate: Number(formData.vat_rate),
        profit_margin: Number(formData.profit_margin),
        commission_rate: Number(formData.commission_rate),
        physical_stock: 0,
      };

      const newProduct = await ProductService.create(payload);
      onSuccess(newProduct);
      setFormData({
        sku: '',
        name: '',
        category_id: '',
        purchase_cost: 0,
        vat_rate: 21,
        profit_margin: 30,
        commission_rate: 5,
      });
      setAttributeValues({});
      setFieldErrors({});
      setIsCategoryLeaf(false);
    } catch (error: any) {
      console.error('Error creando producto rápido:', error);
      const status = error.response?.status;
      const backendError = error.response?.data?.error || 'No se pudo crear el producto.';
      const conflictField = error.response?.data?.field as 'sku' | 'name' | undefined;

      if (status === 409 && conflictField) {
        setFieldErrors({ [conflictField]: backendError });
      } else {
        setFieldErrors({ general: backendError });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm font-sans">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#5B50D6] flex items-center justify-center">
              <PackagePlus className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-base text-slate-900">Alta Rápida de Producto</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {fieldErrors.general && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-rose-700 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{fieldErrors.general}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                SKU *
              </label>
              <input
                type="text"
                name="sku"
                required
                value={formData.sku}
                onChange={handleChange}
                className={`w-full border rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 shadow-sm font-mono ${
                  fieldErrors.sku
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6]'
                }`}
                placeholder="Ej. TAZA-B-01"
              />
              {fieldErrors.sku && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.sku}</p>
              )}
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Nombre *
              </label>
              <input
                type="text"
                name="name"
                required
                value={formData.name}
                onChange={handleChange}
                className={`w-full border rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 shadow-sm ${
                  fieldErrors.name
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6]'
                }`}
                placeholder="Taza Blanca"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.name}</p>
              )}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <CategoryCascader
              compact
              selectedCategoryId={formData.category_id}
              onChange={(catId, isLeaf) => {
                setFormData((prev) => ({ ...prev, category_id: catId }));
                setIsCategoryLeaf(isLeaf);
              }}
            />
          </div>

          {categoryAttributes.length > 0 && (
            <div className="border-t border-slate-100 pt-3 space-y-2.5">
              <p className="text-[11px] font-bold text-[#5B50D6] uppercase tracking-wider">
                Atributos de la Categoría
              </p>
              <div className="grid grid-cols-2 gap-3">
                {categoryAttributes.map((attr) => (
                  <div key={attr.key} className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {attr.name}
                      {attr.unit ? ` (${attr.unit})` : ''}
                      {attr.is_required && <span className="text-rose-600 ml-0.5">*</span>}
                    </label>
                    {attr.data_type === 'SELECT' && attr.options.length > 0 ? (
                      <select
                        value={attributeValues[attr.key] || ''}
                        required={attr.is_required}
                        onChange={(e) =>
                          setAttributeValues((prev) => ({ ...prev, [attr.key]: e.target.value }))
                        }
                        className="w-full border border-slate-200 rounded-xl p-2 text-sm bg-white text-slate-900"
                      >
                        <option value="">Seleccionar...</option>
                        {attr.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : attr.data_type === 'BOOLEAN' ? (
                      <select
                        value={attributeValues[attr.key] || ''}
                        required={attr.is_required}
                        onChange={(e) =>
                          setAttributeValues((prev) => ({ ...prev, [attr.key]: e.target.value }))
                        }
                        className="w-full border border-slate-200 rounded-xl p-2 text-sm bg-white text-slate-900"
                      >
                        <option value="">Sin especificar</option>
                        <option value="Sí">Sí</option>
                        <option value="No">No</option>
                      </select>
                    ) : (
                      <input
                        type={attr.data_type === 'NUMBER' ? 'number' : 'text'}
                        step="any"
                        value={attributeValues[attr.key] || ''}
                        required={attr.is_required}
                        onChange={(e) =>
                          setAttributeValues((prev) => ({ ...prev, [attr.key]: e.target.value }))
                        }
                        className="w-full border border-slate-200 rounded-xl p-2 text-sm bg-white text-slate-900"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Costo Compra ($) *
              </label>
              <input
                type="number"
                name="purchase_cost"
                min="0"
                step="0.01"
                required
                value={formData.purchase_cost}
                onChange={handleChange}
                className="w-full border border-slate-200 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] shadow-sm font-mono"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Impuestos / IVA (%) *
              </label>
              <input
                type="number"
                name="vat_rate"
                min="0"
                step="0.1"
                required
                value={formData.vat_rate}
                onChange={handleChange}
                className="w-full border border-slate-200 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] shadow-sm font-mono"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Margen Ganancia (%) *
              </label>
              <input
                type="number"
                name="profit_margin"
                min="0"
                step="0.1"
                required
                value={formData.profit_margin}
                onChange={handleChange}
                className="w-full border border-slate-200 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] shadow-sm font-mono"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Comisión Vendedor (%) *
              </label>
              <input
                type="number"
                name="commission_rate"
                min="0"
                step="0.1"
                required
                value={formData.commission_rate}
                onChange={handleChange}
                className="w-full border border-slate-200 rounded-xl p-2.5 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] shadow-sm font-mono"
              />
            </div>
          </div>

          <div className="bg-[#5B50D6]/5 border border-[#5B50D6]/20 rounded-xl px-4 py-2.5 flex items-center justify-between">
            <span className="text-xs font-bold text-[#5B50D6]">
              Precio Final calculado (c/ impuestos, margen y comisión)
            </span>
            <span className="text-base font-extrabold text-[#5B50D6] font-mono">
              ${previewFinalPrice.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isCategoryLeaf}
              className={`px-5 py-2.5 text-sm font-bold text-white rounded-xl shadow-sm transition-all ${
                isSubmitting || !isCategoryLeaf
                  ? 'bg-indigo-300 cursor-not-allowed'
                  : 'bg-[#5B50D6] hover:bg-indigo-700 shadow-indigo-600/25'
              }`}
            >
              {isSubmitting ? 'Guardando...' : 'Crear Producto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};