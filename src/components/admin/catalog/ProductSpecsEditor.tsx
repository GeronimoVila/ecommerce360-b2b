import { Plus, Trash2, FileText, ListChecks, ArrowUp, ArrowDown, SlidersHorizontal } from 'lucide-react';
import type { TechnicalSpecItem } from '../../../types/product';
import type { CategoryAttribute } from '../../../types/category';

interface ProductSpecsEditorProps {
  description: string;
  onDescriptionChange: (value: string) => void;
  specs: TechnicalSpecItem[];
  onSpecsChange: (specs: TechnicalSpecItem[]) => void;
  categoryAttributes?: CategoryAttribute[];
  isLoadingAttributes?: boolean;
}

const normalize = (val?: string) =>
  String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const ProductSpecsEditor = ({
  description,
  onDescriptionChange,
  specs,
  onSpecsChange,
  categoryAttributes = [],
  isLoadingAttributes = false,
}: ProductSpecsEditorProps) => {
  const matchesAttribute = (spec: TechnicalSpecItem, attr: CategoryAttribute) => {
    if (spec.attr_key && normalize(spec.attr_key) === normalize(attr.key)) return true;
    return normalize(spec.key) === normalize(attr.name) || normalize(spec.key) === normalize(attr.key);
  };

  const getAttributeValue = (attr: CategoryAttribute): string => {
    const found = specs.find((s) => matchesAttribute(s, attr));
    return found?.value ?? '';
  };

  const handleAttributeValueChange = (attr: CategoryAttribute, newValue: string) => {
    const existingIdx = specs.findIndex((s) => matchesAttribute(s, attr));

    if (!newValue.trim()) {
      if (existingIdx !== -1) {
        onSpecsChange(specs.filter((_, i) => i !== existingIdx));
      }
      return;
    }

    const updatedItem: TechnicalSpecItem = {
      key: attr.name,
      attr_key: attr.key,
      value: newValue,
    };

    if (existingIdx !== -1) {
      const copy = [...specs];
      copy[existingIdx] = updatedItem;
      onSpecsChange(copy);
    } else {
      onSpecsChange([updatedItem, ...specs]);
    }
  };

  const customSpecsWithIndex = specs
    .map((spec, originalIndex) => ({ spec, originalIndex }))
    .filter(({ spec }) => !categoryAttributes.some((attr) => matchesAttribute(spec, attr)));

  const handleAddCustomSpec = () => {
    onSpecsChange([...specs, { key: '', value: '' }]);
  };

  const handleUpdateCustomSpec = (originalIndex: number, field: 'key' | 'value', val: string) => {
    const updated = [...specs];
    updated[originalIndex] = { ...updated[originalIndex], [field]: val };
    onSpecsChange(updated);
  };

  const handleRemoveCustomSpec = (originalIndex: number) => {
    onSpecsChange(specs.filter((_, i) => i !== originalIndex));
  };

  const handleMoveCustomSpec = (customPos: number, direction: -1 | 1) => {
    const targetCustomPos = customPos + direction;
    if (targetCustomPos < 0 || targetCustomPos >= customSpecsWithIndex.length) return;

    const fromIdx = customSpecsWithIndex[customPos].originalIndex;
    const toIdx = customSpecsWithIndex[targetCustomPos].originalIndex;

    const updated = [...specs];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    onSpecsChange(updated);
  };

  return (
    <div className="space-y-6">
      <div>
        <label
          htmlFor="product_description"
          className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
        >
          <FileText className="w-3.5 h-3.5 text-[#5B50D6]" />
          Descripción del Producto (Texto Plano)
        </label>
        <textarea
          id="product_description"
          rows={4}
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder="Describí las características principales, usos recomendados y beneficios del producto..."
          className="mt-1 block w-full border border-slate-200 rounded-xl p-3 bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] transition-colors text-sm shadow-sm leading-relaxed"
        />
        <p className="text-[11px] text-slate-400 mt-1">
          Se mostrará en la tienda online respetando los saltos de línea.
        </p>
      </div>

      {(isLoadingAttributes || categoryAttributes.length > 0) && (
        <div className="border-t border-slate-100 pt-5 space-y-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5B50D6]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Atributos de la Categoría (Filtros en Tienda)
            </label>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Estos valores alimentan los filtros dinámicos del catálogo público y la ficha técnica.
            </p>
          </div>

          {isLoadingAttributes ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
              Cargando atributos de la categoría...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-4 rounded-2xl bg-indigo-50/40 border border-indigo-100">
              {categoryAttributes.map((attr) => {
                const currentVal = getAttributeValue(attr);

                return (
                  <div key={attr.key} className="space-y-1">
                    <label className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>
                        {attr.name}
                        {attr.unit ? ` (${attr.unit})` : ''}
                        {attr.is_required && <span className="text-rose-600 ml-1">*</span>}
                      </span>
                      {attr.is_filterable && (
                        <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-100/70 px-1.5 py-0.5 rounded">
                          Filtrable
                        </span>
                      )}
                    </label>

                    {attr.data_type === 'SELECT' && attr.options.length > 0 ? (
                      <select
                        value={currentVal}
                        required={attr.is_required}
                        onChange={(e) => handleAttributeValueChange(attr, e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6]"
                      >
                        <option value="">Seleccionar {attr.name.toLowerCase()}...</option>
                        {attr.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : attr.data_type === 'BOOLEAN' ? (
                      <select
                        value={currentVal}
                        required={attr.is_required}
                        onChange={(e) => handleAttributeValueChange(attr, e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6]"
                      >
                        <option value="">Sin especificar</option>
                        <option value="Sí">Sí</option>
                        <option value="No">No</option>
                      </select>
                    ) : attr.data_type === 'NUMBER' ? (
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          value={currentVal}
                          required={attr.is_required}
                          onChange={(e) => handleAttributeValueChange(attr, e.target.value)}
                          placeholder={`Ej. 55${attr.unit ? ` ${attr.unit}` : ''}`}
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white text-slate-900 font-mono focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6]"
                        />
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={currentVal}
                        required={attr.is_required}
                        onChange={(e) => handleAttributeValueChange(attr, e.target.value)}
                        placeholder={`Ingresar ${attr.name.toLowerCase()}...`}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="border-t border-slate-100 pt-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <ListChecks className="w-3.5 h-3.5 text-[#5B50D6]" />
              {categoryAttributes.length > 0 ? 'Especificaciones Técnicas Adicionales' : 'Especificaciones Técnicas'}
            </label>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Agregá pares de propiedad y valor adicionales (ej. <span className="font-semibold text-slate-600">Medidas</span> → <span className="font-semibold text-slate-600">42.8 cm x 66 cm x 68 cm</span>).
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddCustomSpec}
            className="inline-flex items-center justify-center gap-1.5 bg-[#1A1D27] hover:bg-slate-800 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors shadow-xs cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Agregar Especificación</span>
          </button>
        </div>

        {customSpecsWithIndex.length === 0 ? (
          <div className="text-center py-6 px-4 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/60 text-xs text-slate-400">
            No cargaste especificaciones adicionales todavía. Hacé clic en{' '}
            <strong className="text-slate-600">“Agregar Especificación”</strong> si necesitás sumar más datos a la ficha técnica.
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <div className="col-span-5">Especificación (Ej. Medidas)</div>
              <div className="col-span-5">Valor (Ej. 42.8 cm x 66 cm x 68 cm)</div>
              <div className="col-span-2 text-right">Orden / Acción</div>
            </div>

            {customSpecsWithIndex.map(({ spec, originalIndex }, customPos) => (
              <div
                key={originalIndex}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-3 sm:p-2 bg-slate-50/80 border border-slate-200/90 rounded-xl"
              >
                <div className="sm:col-span-5">
                  <input
                    type="text"
                    value={spec.key}
                    onChange={(e) => handleUpdateCustomSpec(originalIndex, 'key', e.target.value)}
                    placeholder="Ej. Medidas"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold bg-white text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6]"
                  />
                </div>

                <div className="sm:col-span-5">
                  <input
                    type="text"
                    value={spec.value}
                    onChange={(e) => handleUpdateCustomSpec(originalIndex, 'value', e.target.value)}
                    placeholder="Ej. 42.8 cm x 66 cm x 68 cm"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6]"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => handleMoveCustomSpec(customPos, -1)}
                    disabled={customPos === 0}
                    title="Subir fila"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveCustomSpec(customPos, 1)}
                    disabled={customPos === customSpecsWithIndex.length - 1}
                    title="Bajar fila"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomSpec(originalIndex)}
                    title="Eliminar fila"
                    className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};