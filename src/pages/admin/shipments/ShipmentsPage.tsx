import { useEffect, useState, useCallback } from 'react';
import {
  Truck,
  Clock,
  CheckCircle2,
  MapPin,
  Calendar,
  Search,
  MessageCircle,
  Settings2,
  Package,
  Navigation,
  Phone,
  Save,
  X,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { OrderService } from '../../../services/order.service';
import {
  StorefrontService,
  type ShippingScheduleConfig,
} from '../../../services/storefront.service';
import type {
  HomeDeliveryShipment,
  ShipmentLogisticsStatus,
} from '../../../types/order';
import { ScheduleShipmentModal } from './ScheduleShipmentModal';

const STATUS_BADGES: Record<
  ShipmentLogisticsStatus,
  { label: string; className: string }
> = {
  PENDING_SCHEDULE: {
    label: 'Pendiente de coordinar',
    className: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  SCHEDULED: {
    label: 'Programado',
    className: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  },
  IN_TRANSIT: {
    label: 'En tránsito',
    className: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  },
  DELIVERED: {
    label: 'Entregado',
    className: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  },
};

const PREFERENCE_SHORT: Record<string, string> = {
  MANANA: 'Mañana (08-13h)',
  TARDE: 'Tarde (13-18h)',
  INDISTINTO: 'Horario indistinto',
};

const DEFAULT_CONFIG: ShippingScheduleConfig = {
  working_days: 'Lunes a Viernes',
  start_hour: '08:00',
  end_hour: '18:00',
  time_slots: ['08:00 a 13:00', '13:00 a 18:00', '08:00 a 18:00'],
  operational_note:
    'Los envíos a domicilio se realizan de Lunes a Viernes de 08:00 a 18:00 hs.',
};

function formatShortDate(isoDate: string | null): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function buildWhatsAppUrl(
  shipment: HomeDeliveryShipment,
  config: ShippingScheduleConfig
): string | null {
  if (!shipment.recipient.phone) return null;
  const digits = shipment.recipient.phone.replace(/\D/g, '');
  if (!digits) return null;
  const normalizedPhone = digits.startsWith('54') ? digits : `549${digits}`;

  const addressText = `${shipment.address.street} ${shipment.address.streetNumber}${
    shipment.address.city ? `, ${shipment.address.city}` : ''
  }`;

  let text = '';
  if (
    shipment.delivery_schedule.scheduled_date &&
    shipment.delivery_schedule.time_slot
  ) {
    text = `Hola ${shipment.recipient.name}! Te escribimos de *Legado Hogar* por tu pedido *#${
      shipment.order_number
    }*. Tu envío a domicilio (${addressText}) está programado para el día *${formatShortDate(
      shipment.delivery_schedule.scheduled_date
    )}* en la franja de *${
      shipment.delivery_schedule.time_slot
    } hs*. ¿Confirmás recepción en ese horario?`;
  } else {
    text = `Hola ${shipment.recipient.name}! Te escribimos de *Legado Hogar* para coordinar la entrega de tu pedido *#${shipment.order_number}* en ${addressText}. Nuestro horario de reparto es de *${config.working_days} de ${config.start_hour} a ${config.end_hour} hs*. ¿Qué día y turno te queda más cómodo?`;
  }

  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(text)}`;
}

export const ShipmentsPage = () => {
  const [shipments, setShipments] = useState<HomeDeliveryShipment[]>([]);
  const [kpis, setKpis] = useState({
    pending_schedule: 0,
    scheduled: 0,
    in_transit: 0,
    delivered: 0,
    total: 0,
  });
  const [zones, setZones] = useState<string[]>([]);
  const [scheduleConfig, setScheduleConfig] =
    useState<ShippingScheduleConfig>(DEFAULT_CONFIG);

  const [statusFilter, setStatusFilter] = useState<ShipmentLogisticsStatus | 'ALL'>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [includeUnpaid, setIncludeUnpaid] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedShipment, setSelectedShipment] =
    useState<HomeDeliveryShipment | null>(null);
  const [isEditingConfig, setIsEditingConfig] = useState<boolean>(false);
  const [draftConfig, setDraftConfig] =
    useState<ShippingScheduleConfig>(DEFAULT_CONFIG);
  const [newSlotInput, setNewSlotInput] = useState<string>('');
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [shipmentsRes, configRes] = await Promise.all([
        OrderService.getHomeDeliveryShipments({
          logistics_status: statusFilter,
          zone: zoneFilter,
          scheduled_date: dateFilter,
          search: searchFilter,
          include_unpaid: includeUnpaid,
        }),
        StorefrontService.getShippingScheduleConfig(),
      ]);

      setShipments(shipmentsRes.data);
      setKpis(shipmentsRes.kpis);
      setZones(shipmentsRes.zones);
      setScheduleConfig(configRes);
      setDraftConfig(configRes);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error || 'Error al cargar los envíos a domicilio.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, zoneFilter, dateFilter, searchFilter, includeUnpaid]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleQuickStatusTransition = async (
    shipment: HomeDeliveryShipment,
    nextStatus: 'IN_TRANSIT' | 'DELIVERED'
  ) => {
    if (shipment.logistics_status === nextStatus) return;

    setUpdatingId(shipment.id);
    try {
      await OrderService.updateShipmentSchedule(shipment.id, {
        logistics_status: nextStatus,
        notify_customer: true,
      });
      toast.success(
        nextStatus === 'IN_TRANSIT'
          ? `Pedido #${shipment.order_number} marcado En Tránsito y cliente notificado.`
          : `Pedido #${shipment.order_number} marcado como Entregado.`
      );
      await loadData();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error || 'No se pudo actualizar el estado del envío.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveScheduleConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingConfig(true);
    try {
      const updated = await StorefrontService.updateShippingScheduleConfig({
        working_days: draftConfig.working_days,
        start_hour: draftConfig.start_hour,
        end_hour: draftConfig.end_hour,
        time_slots: draftConfig.time_slots,
        operational_note: draftConfig.operational_note,
      });
      setScheduleConfig(updated);
      setIsEditingConfig(false);
      toast.success('Horarios de reparto actualizados y sincronizados con la tienda.');
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error || 'Error al guardar la ventana horaria.'
      );
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleAddTimeSlot = () => {
    const clean = newSlotInput.trim();
    if (!clean) return;
    if (draftConfig.time_slots.includes(clean)) {
      toast.error('Esa franja horaria ya existe.');
      return;
    }
    setDraftConfig((prev) => ({
      ...prev,
      time_slots: [...prev.time_slots, clean],
    }));
    setNewSlotInput('');
  };

  const handleRemoveTimeSlot = (slotToRemove: string) => {
    if (draftConfig.time_slots.length <= 1) {
      toast.error('Debe quedar al menos una franja horaria configurada.');
      return;
    }
    setDraftConfig((prev) => ({
      ...prev,
      time_slots: prev.time_slots.filter((s) => s !== slotToRemove),
    }));
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Truck className="w-7 h-7 text-indigo-600" />
            <span>Logística y Envíos a Domicilio</span>
          </h1>
          <p className="text-sm text-slate-700 mt-1">
            Organizá rutas por zona, asigná bloques horarios convenientes y notificá al
            cliente en un clic.
          </p>
        </div>
      </div>

      <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 text-slate-900 rounded-2xl p-5 shadow-md border border-indigo-900/50">
        {!isEditingConfig ? (
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/25 border border-indigo-400/30 text-indigo-900 text-xs font-bold uppercase tracking-wider">
                  <Clock className="w-3.5 h-3.5" />
                  Ventana oficial de envíos
                </span>
                <span className="text-base font-extrabold text-slate-950">
                  {scheduleConfig.working_days} de {scheduleConfig.start_hour} a{' '}
                  {scheduleConfig.end_hour} hs
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-700">
                {scheduleConfig.operational_note}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-medium text-slate-600 mr-1">
                  Bloques de reparto activos:
                </span>
                {scheduleConfig.time_slots.map((slot) => (
                  <span
                    key={slot}
                    className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-white/10 text-slate-800 border border-slate-200"
                  >
                    {slot} hs
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDraftConfig(scheduleConfig);
                setIsEditingConfig(true);
              }}
              className="self-start lg:self-center shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-900 text-xs font-bold border border-slate-300 transition-colors"
            >
              <Settings2 className="w-4 h-4" />
              <span>Configurar días y horarios</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveScheduleConfig} className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-900">
                Configurar ventana operativa (Visible también para el cliente al comprar)
              </h2>
              <button
                type="button"
                onClick={() => setIsEditingConfig(false)}
                className="text-slate-600 hover:text-slate-900 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Días hábiles de reparto
                </label>
                <input
                  type="text"
                  value={draftConfig.working_days}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, working_days: e.target.value })
                  }
                  placeholder="Ej: Lunes a Viernes"
                  className="w-full px-3 py-2 rounded-xl bg-white/10 border border-slate-300 text-slate-900 placeholder:text-slate-400 text-sm outline-none focus:border-indigo-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hora inicio
                </label>
                <input
                  type="time"
                  value={draftConfig.start_hour}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, start_hour: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white/10 border border-slate-300 text-slate-900 text-sm outline-none focus:border-indigo-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hora fin
                </label>
                <input
                  type="time"
                  value={draftConfig.end_hour}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, end_hour: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white/10 border border-slate-300 text-slate-900 text-sm outline-none focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mensaje informativo para clientes en el checkout
              </label>
              <input
                type="text"
                value={draftConfig.operational_note}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, operational_note: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-white/10 border border-slate-300 text-slate-900 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Franjas horarias predefinidas para armar rutas
              </label>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {draftConfig.time_slots.map((slot) => (
                  <span
                    key={slot}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/30 border border-indigo-400/40 text-indigo-950 text-xs font-semibold"
                  >
                    {slot} hs
                    <button
                      type="button"
                      onClick={() => handleRemoveTimeSlot(slot)}
                      className="text-indigo-800 hover:text-rose-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 max-w-xs">
                <input
                  type="text"
                  value={newSlotInput}
                  onChange={(e) => setNewSlotInput(e.target.value)}
                  placeholder="Ej: 15:00 a 18:00"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-white/10 border border-slate-300 text-slate-900 placeholder:text-slate-400 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddTimeSlot}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Agregar
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditingConfig(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingConfig}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>{isSavingConfig ? 'Guardando...' : 'Guardar configuración'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-22 ${
            statusFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900 shadow-md'
              : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-semibold leading-snug">Total con envío</p>
          <p className="text-2xl font-extrabold mt-2">{kpis.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('PENDING_SCHEDULE')}
          className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-22 ${
            statusFilter === 'PENDING_SCHEDULE'
              ? 'bg-amber-600 text-white border-amber-600 shadow-md'
              : 'bg-white text-slate-900 border-slate-200 hover:border-amber-300'
          }`}
        >
          <p className="text-xs font-semibold leading-snug">Pendientes de coordinar</p>
          <p className="text-2xl font-extrabold mt-2">{kpis.pending_schedule}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('SCHEDULED')}
          className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-22 ${
            statusFilter === 'SCHEDULED'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
              : 'bg-white text-slate-900 border-slate-200 hover:border-indigo-300'
          }`}
        >
          <p className="text-xs font-semibold leading-snug">Programados</p>
          <p className="text-2xl font-extrabold mt-2">{kpis.scheduled}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('IN_TRANSIT')}
          className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-22 ${
            statusFilter === 'IN_TRANSIT'
              ? 'bg-sky-600 text-white border-sky-600 shadow-md'
              : 'bg-white text-slate-900 border-slate-200 hover:border-sky-300'
          }`}
        >
          <p className="text-xs font-semibold leading-snug">En tránsito</p>
          <p className="text-2xl font-extrabold mt-2">{kpis.in_transit}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('DELIVERED')}
          className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-22 col-span-2 sm:col-span-1 ${
            statusFilter === 'DELIVERED'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
              : 'bg-white text-slate-900 border-slate-200 hover:border-emerald-300'
          }`}
        >
          <p className="text-xs font-semibold leading-snug">Entregados</p>
          <p className="text-2xl font-extrabold mt-2">{kpis.delivered}</p>
        </button>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Buscar por #pedido, cliente, teléfono, calle o producto..."
            className="w-full pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>

        <select
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white text-slate-900 font-medium outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todas las zonas / localidades</option>
          {zones.map((z) => (
            <option key={z} value={z}>
              Zona: {z}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          title="Filtrar por fecha programada"
          className="px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
        />

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 px-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeUnpaid}
            onChange={(e) => setIncludeUnpaid(e.target.checked)}
            className="rounded text-indigo-600 focus:ring-indigo-500"
          />
          <span>Incluir pendientes de pago</span>
        </label>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-700 font-medium text-sm">
          Cargando envíos a domicilio...
        </div>
      ) : shipments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <Package className="w-10 h-10 text-slate-500 mx-auto" />
          <p className="text-base font-bold text-slate-900">
            No hay envíos a domicilio con los filtros seleccionados
          </p>
          <p className="text-xs text-slate-700">
            Solo se muestran aquí las compras donde el cliente eligió envío a domicilio.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {shipments.map((shipment) => {
            const badge = STATUS_BADGES[shipment.logistics_status];
            const waUrl = buildWhatsAppUrl(shipment, scheduleConfig);
            const canChangeDeliveryStatus =
              shipment.logistics_status === 'SCHEDULED' ||
              shipment.logistics_status === 'IN_TRANSIT' ||
              shipment.logistics_status === 'DELIVERED';

            return (
              <div
                key={shipment.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-shadow p-5"
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-2.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-sm font-extrabold text-slate-950 bg-slate-100 px-2.5 py-1 rounded-lg">
                        #{shipment.order_number}
                      </span>
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {shipment.order_status === 'PENDING' && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                          Pago pendiente ({shipment.payment_method})
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-600">
                        Compra:{' '}
                        {new Date(shipment.created_at).toLocaleDateString('es-AR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-1">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                          Destinatario
                        </p>
                        <p className="text-sm font-bold text-slate-950">
                          {shipment.recipient.name}
                          {shipment.recipient.dni ? (
                            <span className="text-xs font-medium text-slate-700 ml-2">
                              DNI {shipment.recipient.dni}
                            </span>
                          ) : null}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-800">
                          {shipment.recipient.phone && (
                            <span className="inline-flex items-center gap-1 font-medium">
                              <Phone className="w-3.5 h-3.5 text-slate-600" />
                              {shipment.recipient.phone}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-indigo-800 font-semibold">
                            <Clock className="w-3.5 h-3.5" />
                            {PREFERENCE_SHORT[shipment.address.preferredTimeSlot] ||
                              shipment.address.preferredTimeSlot}
                          </span>
                        </div>
                      </div>

                      <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-1">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                          Dirección de entrega
                        </p>
                        <p className="text-sm font-bold text-slate-950 flex items-start gap-1.5">
                          <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <span>
                            {shipment.address.street} {shipment.address.streetNumber}
                            {shipment.address.floorApartment
                              ? `, ${shipment.address.floorApartment}`
                              : ''}
                          </span>
                        </p>
                        <p className="text-xs text-slate-800 pl-5">
                          <strong>{shipment.address.city}</strong>,{' '}
                          {shipment.address.province} — CP {shipment.address.postalCode}
                        </p>
                        {shipment.address.notes && (
                          <p className="text-xs text-amber-900 font-medium bg-amber-50/90 px-2 py-1 rounded-lg mt-1">
                            Ref: {shipment.address.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {shipment.items.map((item) => (
                        <span
                          key={item.id}
                          className="inline-flex items-center gap-1.5 text-xs bg-slate-100 text-slate-800 px-2.5 py-1 rounded-lg font-medium"
                        >
                          <strong className="text-slate-950">{item.quantity}x</strong>{' '}
                          {item.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="lg:w-72 shrink-0 flex flex-col justify-between gap-3 bg-indigo-50/50 border border-indigo-100 rounded-xl p-4">
                    {shipment.delivery_schedule.scheduled_date ? (
                      <div className="space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                          Entrega Coordinada
                        </p>
                        <p className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-indigo-700" />
                          {formatShortDate(shipment.delivery_schedule.scheduled_date)}
                        </p>
                        <p className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          {shipment.delivery_schedule.time_slot} hs
                        </p>
                        {shipment.delivery_schedule.driver_name && (
                          <p className="text-xs text-slate-800">
                            Transporte: <strong>{shipment.delivery_schedule.driver_name}</strong>
                          </p>
                        )}
                        {shipment.delivery_schedule.internal_note && (
                          <p className="text-[11px] text-slate-700 italic">
                            “{shipment.delivery_schedule.internal_note}”
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                          Sin fecha asignada
                        </p>
                        <p className="text-xs text-slate-700">
                          Asigná día y franja horaria para notificar al cliente.
                        </p>
                      </div>
                    )}

                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedShipment(shipment)}
                        className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          {shipment.delivery_schedule.scheduled_date
                            ? 'Reprogramar / Editar'
                            : 'Programar Envío'}
                        </span>
                      </button>

                      {canChangeDeliveryStatus && (
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-slate-700">
                            Estado de entrega
                          </label>
                          <select
                            disabled={updatingId === shipment.id}
                            value={
                              shipment.logistics_status === 'IN_TRANSIT' ||
                              shipment.logistics_status === 'DELIVERED'
                                ? shipment.logistics_status
                                : ''
                            }
                            onChange={(e) => {
                              const value = e.target.value as 'IN_TRANSIT' | 'DELIVERED';
                              if (value) {
                                handleQuickStatusTransition(shipment, value);
                              }
                            }}
                            className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                          >
                            {shipment.logistics_status === 'SCHEDULED' && (
                              <option value="" disabled>
                                Seleccionar estado...
                              </option>
                            )}
                            <option value="IN_TRANSIT">En tránsito</option>
                            <option value="DELIVERED">Entregado</option>
                          </select>
                        </div>
                      )}

                      {shipment.logistics_status === 'SCHEDULED' && (
                        <button
                          type="button"
                          disabled={updatingId === shipment.id}
                          onClick={() =>
                            handleQuickStatusTransition(shipment, 'IN_TRANSIT')
                          }
                          className="w-full py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Marcar En Tránsito</span>
                        </button>
                      )}

                      {shipment.logistics_status === 'IN_TRANSIT' && (
                        <button
                          type="button"
                          disabled={updatingId === shipment.id}
                          onClick={() =>
                            handleQuickStatusTransition(shipment, 'DELIVERED')
                          }
                          className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirmar Entregado</span>
                        </button>
                      )}

                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Avisar por WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedShipment && (
        <ScheduleShipmentModal
          shipment={selectedShipment}
          scheduleConfig={scheduleConfig}
          onClose={() => setSelectedShipment(null)}
          onSuccess={loadData}
        />
      )}
    </div>
  );
};