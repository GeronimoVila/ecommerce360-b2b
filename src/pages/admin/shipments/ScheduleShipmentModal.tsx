import { useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  Truck,
  MapPin,
  User,
  Phone,
  CheckCircle2,
  Bell,
  FileText,
} from 'lucide-react';
import { toast } from 'sonner';
import { OrderService } from '../../../services/order.service';
import type { HomeDeliveryShipment, ShipmentLogisticsStatus } from '../../../types/order';
import type { ShippingScheduleConfig } from '../../../services/storefront.service';

interface ScheduleShipmentModalProps {
  shipment: HomeDeliveryShipment;
  scheduleConfig: ShippingScheduleConfig;
  onClose: () => void;
  onSuccess: () => void;
}

const PREFERENCE_LABELS: Record<string, string> = {
  MANANA: 'Preferencia: Mañana (08:00 a 13:00)',
  TARDE: 'Preferencia: Tarde (13:00 a 18:00)',
  INDISTINTO: 'Preferencia: Indistinto',
};

function getTomorrowIsoDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

export const ScheduleShipmentModal = ({
  shipment,
  scheduleConfig,
  onClose,
  onSuccess,
}: ScheduleShipmentModalProps) => {
  const [scheduledDate, setScheduledDate] = useState<string>(
    shipment.delivery_schedule.scheduled_date || getTomorrowIsoDate()
  );

  const defaultSlot =
    shipment.delivery_schedule.time_slot ||
    (shipment.address.preferredTimeSlot === 'MANANA'
      ? scheduleConfig.time_slots[0] || '08:00 a 13:00'
      : shipment.address.preferredTimeSlot === 'TARDE'
      ? scheduleConfig.time_slots[1] || '13:00 a 18:00'
      : scheduleConfig.time_slots[0] || '08:00 a 13:00');

  const isCustomInitialSlot =
    Boolean(defaultSlot) && !scheduleConfig.time_slots.includes(defaultSlot);

  const [selectedSlot, setSelectedSlot] = useState<string>(
    isCustomInitialSlot ? 'CUSTOM' : defaultSlot
  );
  const [customSlot, setCustomSlot] = useState<string>(
    isCustomInitialSlot ? defaultSlot : ''
  );
  const [driverName, setDriverName] = useState<string>(
    shipment.delivery_schedule.driver_name || ''
  );
  const [internalNote, setInternalNote] = useState<string>(
    shipment.delivery_schedule.internal_note || ''
  );
  const [logisticsStatus, setLogisticsStatus] = useState<ShipmentLogisticsStatus>(
    shipment.logistics_status === 'PENDING_SCHEDULE'
      ? 'SCHEDULED'
      : shipment.logistics_status
  );
  const [notifyCustomer, setNotifyCustomer] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const resolvedSlot =
    selectedSlot === 'CUSTOM' ? customSlot.trim() : selectedSlot.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (logisticsStatus !== 'PENDING_SCHEDULE') {
      if (!scheduledDate) {
        toast.error('Selecciona una fecha de entrega.');
        return;
      }
      if (!resolvedSlot) {
        toast.error('Indica una franja horaria de entrega.');
        return;
      }
    }

    setIsSaving(true);
    try {
      await OrderService.updateShipmentSchedule(shipment.id, {
        scheduled_date: scheduledDate || null,
        time_slot: resolvedSlot || null,
        driver_name: driverName.trim() || null,
        internal_note: internalNote.trim() || null,
        logistics_status: logisticsStatus,
        notify_customer: notifyCustomer,
      });

      toast.success(`Envío #${shipment.order_number} coordinado correctamente.`);
      onSuccess();
      onClose();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error || 'No se pudo guardar la programación del envío.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold leading-tight">
                Coordinar Envío — Pedido #{shipment.order_number}
              </h3>
              <p className="text-xs text-slate-300">
                Ventana general: {scheduleConfig.working_days} de {scheduleConfig.start_hour} a{' '}
                {scheduleConfig.end_hour} hs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4 space-y-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <User className="w-4 h-4 text-indigo-600" />
                {shipment.recipient.name}
              </span>
              {shipment.recipient.phone && (
                <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  {shipment.recipient.phone}
                </span>
              )}
            </div>

            <p className="text-slate-700 flex items-start gap-1.5">
              <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>
                {shipment.address.street} {shipment.address.streetNumber}
                {shipment.address.floorApartment ? ` (${shipment.address.floorApartment})` : ''} —{' '}
                <strong>{shipment.address.city}</strong>, {shipment.address.province} (CP{' '}
                {shipment.address.postalCode})
              </span>
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                <Clock className="w-3.5 h-3.5" />
                {PREFERENCE_LABELS[shipment.address.preferredTimeSlot] ||
                  `Preferencia: ${shipment.address.preferredTimeSlot}`}
              </span>
              {shipment.address.notes && (
                <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                  Ref: {shipment.address.notes}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Fecha de entrega
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                  required={logisticsStatus !== 'PENDING_SCHEDULE'}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Estado logístico
              </label>
              <select
                value={logisticsStatus}
                onChange={(e) =>
                  setLogisticsStatus(e.target.value as ShipmentLogisticsStatus)
                }
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-medium text-slate-800"
              >
                <option value="SCHEDULED">Programado (Fecha y franja asignada)</option>
                <option value="IN_TRANSIT">En camino (Salió a reparto)</option>
                <option value="DELIVERED">Entregado</option>
                <option value="PENDING_SCHEDULE">Pendiente de coordinar</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
              Franja horaria conveniente para el reparto
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {scheduleConfig.time_slots.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setSelectedSlot(slot)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border text-center transition-all ${
                    selectedSlot === slot
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                  }`}
                >
                  {slot} hs
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedSlot('CUSTOM')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border text-center transition-all ${
                  selectedSlot === 'CUSTOM'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                }`}
              >
                Horario puntual...
              </button>
            </div>

            {selectedSlot === 'CUSTOM' && (
              <input
                type="text"
                value={customSlot}
                onChange={(e) => setCustomSlot(e.target.value)}
                placeholder="Ej: 10:30 a 12:00"
                className="mt-2.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Repartidor / Transporte (Opcional)
              </label>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Ej: Flete Propio / Carlos"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Nota interna de hoja de ruta
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  placeholder="Ej: Llamar 15 min antes"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-3 p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80 cursor-pointer">
            <input
              type="checkbox"
              checked={notifyCustomer}
              onChange={(e) => setNotifyCustomer(e.target.checked)}
              className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
            />
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <Bell className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                Enviar notificación automática al cliente en su cuenta de la tienda con el día y
                franja horaria confirmada.
              </span>
            </div>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 rounded-xl shadow-md shadow-indigo-600/20 flex items-center gap-2 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSaving ? 'Guardando...' : 'Guardar Coordinación'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};