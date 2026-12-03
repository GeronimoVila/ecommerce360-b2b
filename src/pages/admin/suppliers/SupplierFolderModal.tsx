import { useState, useEffect, useMemo } from 'react';
import { X, FolderOpen, Search, Check, Package } from 'lucide-react';
import { toast } from 'sonner';
import {
  SupplierService,
  type Supplier,
  type SupplierFolder,
} from '../../../services/supplier.service';
import type { Product } from '../../../types/product';

interface SupplierFolderModalProps {
  isOpen: boolean;
  onClose: () => void;
  supplier: Supplier | null;
  folder?: SupplierFolder | null;
  catalogProducts: Product[];
  onSuccess: () => void;
}

const FOLDER_COLORS = [
  { key: 'azul', label: 'Azul', badge: 'bg-indigo-100 text-indigo-900 border-indigo-200' },
  { key: 'sky', label: 'Celeste', badge: 'bg-sky-100 text-sky-900 border-sky-200' },
  { key: 'emerald', label: 'Verde', badge: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  { key: 'amarillo', label: 'Amarillo', badge: 'bg-amber-100 text-amber-900 border-amber-200' },
  { key: 'rojo', label: 'Rojo', badge: 'bg-rose-100 text-rose-900 border-rose-200' },
];

export const SupplierFolderModal = ({
  isOpen,
  onClose,
  supplier,
  folder,
  catalogProducts,
  onSuccess,
}: SupplierFolderModalProps) => {
  const [name, setName] = useState('');
  const [brands, setBrands] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('azul');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (folder) {
      setName(folder.name);
      setBrands(folder.brands || '');
      setDescription(folder.description || '');
      setColor(folder.color || 'azul');
      setSelectedProductIds(folder.products.map((p) => p.product_id));
    } else {
      setName('');
      setBrands('');
      setDescription('');
      setColor('azul');
      setSelectedProductIds([]);
    }
    setProductSearch('');
  }, [folder, isOpen]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return catalogProducts;
    return catalogProducts.filter(
      (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
  }, [catalogProducts, productSearch]);

  if (!isOpen || !supplier) return null;

  const toggleProduct = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Ingresá el nombre de la carpeta (ej. Carpeta Heladeras).');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        brands: brands.trim() || undefined,
        description: description.trim() || undefined,
        color,
        product_ids: selectedProductIds,
      };

      if (folder) {
        await SupplierService.updateFolder(folder.id, payload);
        toast.success(`Carpeta "${name}" actualizada.`);
      } else {
        await SupplierService.createFolder(supplier.id, payload);
        toast.success(`Carpeta "${name}" agregada a ${supplier.name}.`);
      }

      onSuccess();
      onClose();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || 'Error al guardar la carpeta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                {folder ? 'Editar Carpeta de Productos' : 'Nueva Carpeta de Proveedor'}
              </h3>
              <p className="text-xs text-slate-600">Proveedor: {supplier.name}</p>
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Nombre de la Carpeta *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Carpeta Heladeras"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Marcas / Características distintivas
              </label>
              <input
                type="text"
                value={brands}
                onChange={(e) => setBrands(e.target.value)}
                placeholder="Ej. Samsung / Whirlpool - Línea Inverter"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Detalle de medidas / notas de catálogo
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Modelos de 300L a 450L, entrega en 7 días"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Etiqueta de color
              </label>
              <div className="flex items-center gap-1.5 pt-1">
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setColor(c.key)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                      c.badge
                    } ${color === c.key ? 'ring-2 ring-slate-900 scale-105' : 'opacity-70'}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Productos incluidos en esta carpeta ({selectedProductIds.length})
              </label>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Buscar producto del catálogo por nombre o SKU para agregar..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="border border-slate-200 rounded-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
              {filteredProducts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-600">
                  No se encontraron productos con esa búsqueda.
                </div>
              ) : (
                filteredProducts.map((prod) => {
                  const isChecked = selectedProductIds.includes(prod.id);
                  return (
                    <div
                      key={prod.id}
                      onClick={() => toggleProduct(prod.id)}
                      className={`p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isChecked ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            isChecked
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isChecked && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {prod.name}
                          </p>
                          <p className="text-xs text-slate-600 font-mono">
                            SKU: {prod.sku} · Stock actual: {prod.physical_stock} u.
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg shrink-0 inline-flex items-center gap-1">
                        <Package className="w-3.5 h-3.5 text-slate-500" />
                        Costo: ${Number(prod.purchase_cost || 0).toLocaleString('es-AR')}
                      </span>
                    </div>
                  );
                })
              )}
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
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm disabled:opacity-60"
            >
              {isSubmitting ? 'Guardando...' : 'Guardar Carpeta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};