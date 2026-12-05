import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Landmark,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  XCircle,
  User,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Banknote,
  FileText,
  ExternalLink,
  X,
  Upload,
  Printer,
} from 'lucide-react';
import { toast } from 'sonner';
import { CreditService } from '../../../services/credit.service';
import type { CreditPlan, CreditPlanStatus, CreditInstallment, InstallmentStatus } from '../../../types/credit';
import { useAuthStore } from '../../../store/authStore';
import { printCreditReceiptTicket } from '../../../utils/printCreditReceiptTicket';

const PLAN_STATUS_META: Record<
  CreditPlanStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  ACTIVE: {
    label: 'Activo / Al día',
    badgeClass: 'bg-indigo-50 text-[#5B50D6] border-indigo-200',
    dotClass: 'bg-[#5B50D6]',
  },
  COMPLETED: {
    label: 'Cancelado Total',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  DEFAULTED: {
    label: 'Con Cuotas Vencidas',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  CANCELED: {
    label: 'Anulado',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

const INSTALLMENT_STATUS_META: Record<
  InstallmentStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: 'Pendiente',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  PAID: {
    label: 'Pagada',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  OVERDUE: {
    label: 'Vencida',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  CANCELED: {
    label: 'Anulada',
    badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
  },
};

export const HouseCreditsPage = () => {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN';

  const [plans, setPlans] = useState<CreditPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<CreditPlanStatus | 'ALL'>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [expandedPlanIds, setExpandedPlanIds] = useState<Record<string, boolean>>({});

  const [collectingModal, setCollectingModal] = useState<{
    plan: CreditPlan;
    installment: CreditInstallment;
  } | null>(null);
  const [collectionMethod, setCollectionMethod] = useState<'EFECTIVO' | 'TRANSFERENCIA' | 'MP' | 'OTRO'>('EFECTIVO');
  const [transactionRef, setTransactionRef] = useState('');
  const [collectionNotes, setCollectionNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [isSubmittingCollection, setIsSubmittingCollection] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchPlans = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await CreditService.getAll({
        status: statusFilter,
        search: debouncedSearch || undefined,
      });
      setPlans(data);
    } catch (error: any) {
      console.error('[HouseCreditsPage] Error:', error);
      toast.error(error?.response?.data?.error || 'Error al cargar los Créditos de la Casa.');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, debouncedSearch]);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const kpis = useMemo(() => {
    let totalFinanced = 0;
    let totalCollected = 0;
    let totalPending = 0;
    let overduePlans = 0;

    for (const p of plans) {
      if (p.status === 'CANCELED') continue;
      totalFinanced += p.total_financed;
      totalCollected += p.paid_total;
      totalPending += p.pending_total;
      if (p.overdue_count > 0 || p.status === 'DEFAULTED') overduePlans += 1;
    }

    return {
      totalFinanced: Math.round(totalFinanced * 100) / 100,
      totalCollected: Math.round(totalCollected * 100) / 100,
      totalPending: Math.round(totalPending * 100) / 100,
      overduePlans,
    };
  }, [plans]);

  const toggleExpand = (planId: string) => {
    setExpandedPlanIds((prev) => ({ ...prev, [planId]: !prev[planId] }));
  };

  const openCollectModal = (plan: CreditPlan, installment: CreditInstallment) => {
    setCollectingModal({ plan, installment });
    setCollectionMethod('EFECTIVO');
    setTransactionRef('');
    setCollectionNotes('');
    setReceiptFile(null);
  };

  const handlePrintInstallmentTicket = (
    plan: CreditPlan,
    installment: CreditInstallment,
    overrides?: {
      paidAmount?: number;
      paidAt?: string;
      collectionMethod?: string;
      transactionRef?: string | null;
      remainingBalance?: number;
      remainingInstallmentsCount?: number;
    }
  ) => {
    const unpaidAfter = plan.installments.filter(
      (i) =>
        i.id !== installment.id &&
        (i.status === 'PENDING' || i.status === 'OVERDUE')
    );

    const calculatedRemainingBalance = unpaidAfter.reduce(
      (acc, i) => acc + Number(i.amount),
      0
    );

    printCreditReceiptTicket({
      plan,
      installment,
      paidAmount:
        overrides?.paidAmount ??
        installment.paid_amount ??
        installment.amount,
      paidAt:
        overrides?.paidAt ??
        installment.paid_at ??
        new Date().toISOString(),
      collectionMethod:
        overrides?.collectionMethod ??
        installment.collection_method ??
        'EFECTIVO',
      transactionRef:
        overrides?.transactionRef !== undefined
          ? overrides.transactionRef
          : installment.transaction_ref,
      collectorName: user?.email || null,
      remainingBalance:
        overrides?.remainingBalance ??
        Math.round(calculatedRemainingBalance * 100) / 100,
      remainingInstallmentsCount:
        overrides?.remainingInstallmentsCount ?? unpaidAfter.length,
    });
  };

  const handleConfirmCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingModal) return;

    const { plan, installment } = collectingModal;
    const trimmedRef = transactionRef.trim() || undefined;

    setIsSubmittingCollection(true);
    try {
      let receiptUrl: string | undefined;
      if (receiptFile) {
        receiptUrl = await CreditService.uploadReceiptPdf(installment.id, receiptFile);
      }

      const res = await CreditService.payInstallment(installment.id, {
        collection_method: collectionMethod,
        transaction_ref: trimmedRef,
        receipt_url: receiptUrl,
        notes: collectionNotes.trim() || undefined,
      });

      toast.success(res.message || 'Cuota cobrada con éxito.');

      const updatedInstallment = res?.data?.installment;
      const updatedPlanSummary = res?.data?.plan;

      handlePrintInstallmentTicket(plan, installment, {
        paidAmount:
          updatedInstallment?.paid_amount != null
            ? Number(updatedInstallment.paid_amount)
            : installment.amount,
        paidAt: updatedInstallment?.paid_at || new Date().toISOString(),
        collectionMethod,
        transactionRef: trimmedRef || null,
        remainingBalance:
          updatedPlanSummary?.pending_total != null
            ? Number(updatedPlanSummary.pending_total)
            : undefined,
        remainingInstallmentsCount:
          updatedPlanSummary?.installments_count != null &&
          updatedPlanSummary?.paid_count != null
            ? Math.max(
                0,
                Number(updatedPlanSummary.installments_count) -
                  Number(updatedPlanSummary.paid_count)
              )
            : undefined,
      });

      setCollectingModal(null);
      fetchPlans();
    } catch (error: any) {
      console.error('[HouseCreditsPage] Error cobrando cuota:', error);
      toast.error(error?.response?.data?.error || 'No se pudo registrar el cobro de la cuota.');
    } finally {
      setIsSubmittingCollection(false);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 bg-[#F8FAFC] min-h-full font-sans text-slate-900">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-[#5B50D6] flex items-center justify-center shrink-0">
            <Landmark className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900">
              Créditos de la Casa y Cuentas Corrientes
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {isAdmin
                ? 'Auditoría global de financiaciones otorgadas por vendedores, vencimientos y cobranza de cuotas.'
                : 'Seguimiento de tus ventas financiadas con Crédito de la Casa y registro de cobro de cuotas.'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Cartera Financiada
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1 font-mono">
            ${kpis.totalFinanced.toLocaleString('es-AR')}
          </p>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">
              Total Cobrado
            </p>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-1 font-mono">
            ${kpis.totalCollected.toLocaleString('es-AR')}
          </p>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
              Saldo a Cobrar
            </p>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-amber-700 mt-1 font-mono">
            ${kpis.totalPending.toLocaleString('es-AR')}
          </p>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">
              Planes en Mora
            </p>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-black text-rose-700 mt-1 font-mono">{kpis.overduePlans}</p>
        </div>
      </div>

      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por cliente, DNI, email o vendedor..."
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] outline-none shadow-sm"
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-500">Estado:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as CreditPlanStatus | 'ALL')}
            className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 bg-white focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] outline-none shadow-sm"
          >
            <option value="ALL">Todos los créditos</option>
            <option value="ACTIVE">Activos / Al día</option>
            <option value="DEFAULTED">Con cuotas vencidas</option>
            <option value="COMPLETED">Cancelados totalmente</option>
            <option value="CANCELED">Anulados</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 flex justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#5B50D6]" />
        </div>
      ) : plans.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-14 text-center text-slate-400 flex flex-col items-center gap-2">
          <Landmark className="w-10 h-10 text-slate-300" />
          <p className="font-bold text-slate-600 text-sm">
            No hay operaciones de Crédito de la Casa registradas
          </p>
          <p className="text-xs text-slate-400">
            Cuando un vendedor habilite Crédito de la Casa en un pedido asistido, aparecerá aquí con su plan de cuotas.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {plans.map((plan) => {
            const statusMeta = PLAN_STATUS_META[plan.status] || PLAN_STATUS_META.ACTIVE;
            const isExpanded = Boolean(expandedPlanIds[plan.id]);

            const sortedInstallments = [...plan.installments].sort(
              (a, b) => a.installment_number - b.installment_number
            );
            const nextPayableInstallmentId =
              plan.status === 'CANCELED'
                ? null
                : sortedInstallments.find(
                    (i) => i.status === 'PENDING' || i.status === 'OVERDUE'
                  )?.id ?? null;

            return (
              <div
                key={plan.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono font-extrabold text-slate-900 text-sm">
                        #ORD-{plan.order_number}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold border ${statusMeta.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                        {statusMeta.label}
                      </span>
                      <span className="text-xs text-slate-400">
                        {new Date(plan.created_at).toLocaleDateString('es-AR')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                        <User className="w-3.5 h-3.5 text-[#5B50D6]" />
                        {plan.customer.name}
                        {plan.customer.dni ? ` (DNI ${plan.customer.dni})` : ''}
                      </span>

                      <span className="inline-flex items-center gap-1.5 text-slate-500">
                        <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                        Autorizó: <strong className="text-slate-700">{plan.authorized_seller.name}</strong>
                      </span>
                    </div>

                    {plan.notes && (
                      <p className="text-xs text-slate-500 italic bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                        Nota: "{plan.notes}"
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-5">
                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Progreso Cuotas
                      </p>
                      <p className="font-mono font-extrabold text-slate-900 text-sm">
                        {plan.paid_count} / {plan.installments_count} pagadas
                      </p>
                      {plan.down_payment > 0 && (
                        <p className="text-[11px] text-emerald-700 font-semibold">
                          Anticipo: ${plan.down_payment.toLocaleString('es-AR')}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Saldo Pendiente
                      </p>
                      <p className="font-mono font-black text-[#5B50D6] text-base">
                        ${plan.pending_total.toLocaleString('es-AR')}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        Total financiado: ${plan.total_financed.toLocaleString('es-AR')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpand(plan.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors cursor-pointer"
                    >
                      <span>{isExpanded ? 'Ocultar Cuotas' : 'Ver Cuotas'}</span>
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/60 p-5 space-y-4">
                    <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                      <span className="bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                        Valor lista: <strong className="font-mono">${plan.base_order_amount.toLocaleString('es-AR')}</strong>
                      </span>
                      <span className="bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                        Capital financiado: <strong className="font-mono">${plan.financed_principal.toLocaleString('es-AR')}</strong>
                      </span>
                      <span className="bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                        Coeficiente aplicado: <strong className="font-mono">x {plan.applied_coefficient.toFixed(4)}</strong>
                      </span>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            <th className="py-3 px-4">Cuota</th>
                            <th className="py-3 px-4">Vencimiento</th>
                            <th className="py-3 px-4">Importe</th>
                            <th className="py-3 px-4">Estado</th>
                            <th className="py-3 px-4">Detalle de Cobro / Auditoría</th>
                            <th className="py-3 px-4 text-right">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sortedInstallments.map((inst) => {
                            const instMeta = INSTALLMENT_STATUS_META[inst.status] || INSTALLMENT_STATUS_META.PENDING;
                            const isNextToCollect = inst.id === nextPayableInstallmentId;
                            const isFutureInstallment =
                              (inst.status === 'PENDING' || inst.status === 'OVERDUE') && !isNextToCollect;

                            return (
                              <tr key={inst.id} className="hover:bg-slate-50/70">
                                <td className="py-3 px-4 font-mono font-bold text-slate-900">
                                  #{inst.installment_number} de {plan.installments_count}
                                </td>
                                <td className="py-3 px-4 text-slate-700 font-medium">
                                  {new Date(inst.due_date).toLocaleDateString('es-AR')}
                                </td>
                                <td className="py-3 px-4 font-mono font-extrabold text-slate-900">
                                  ${inst.amount.toLocaleString('es-AR')}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`inline-flex px-2.5 py-0.5 rounded-md font-bold border ${instMeta.badgeClass}`}
                                  >
                                    {instMeta.label}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-slate-600">
                                  {inst.status === 'PAID' ? (
                                    <div className="space-y-0.5">
                                      <p className="font-semibold text-emerald-700">
                                        Cobrada el {inst.paid_at ? new Date(inst.paid_at).toLocaleDateString('es-AR') : ''} · {inst.collection_method}
                                      </p>
                                      {inst.transaction_ref && (
                                        <p className="font-mono text-[11px] text-slate-500">
                                          Ref: {inst.transaction_ref}
                                        </p>
                                      )}
                                      {inst.receipt_url && (
                                        <a
                                          href={inst.receipt_url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1 text-[#5B50D6] hover:underline font-semibold"
                                        >
                                          <FileText className="w-3 h-3" /> Ver comprobante PDF
                                          <ExternalLink className="w-3 h-3" />
                                        </a>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  {isNextToCollect ? (
                                    <button
                                      type="button"
                                      onClick={() => openCollectModal(plan, inst)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5B50D6] hover:bg-indigo-700 text-white font-bold shadow-sm transition-colors cursor-pointer"
                                    >
                                      <Banknote className="w-3.5 h-3.5" /> Registrar Cobro
                                    </button>
                                  ) : isFutureInstallment ? (
                                    <span className="inline-flex items-center gap-1 text-slate-400 text-[11px] font-medium">
                                      <Clock className="w-3.5 h-3.5" /> En espera
                                    </span>
                                  ) : inst.status === 'CANCELED' ? (
                                    <span className="inline-flex items-center gap-1 text-slate-400">
                                      <XCircle className="w-3.5 h-3.5" /> Anulada
                                    </span>
                                  ) : (
                                    <div className="inline-flex items-center justify-end gap-2">
                                      <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Pagada
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handlePrintInstallmentTicket(plan, inst)}
                                        title="Imprimir ticket térmico 57mm"
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer"
                                      >
                                        <Printer className="w-3.5 h-3.5 text-[#5B50D6]" /> Ticket 57mm
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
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

      {collectingModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleConfirmCollection}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-[#5B50D6] flex items-center justify-center">
                  <Banknote className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Cobrar Cuota #{collectingModal.installment.installment_number} de{' '}
                    {collectingModal.plan.installments_count}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {collectingModal.plan.customer.name} · #ORD-{collectingModal.plan.order_number}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCollectingModal(null)}
                disabled={isSubmittingCollection}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-indigo-50/70 border border-indigo-100 p-3.5 rounded-xl flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-900">Importe de la cuota:</span>
                <span className="text-lg font-black font-mono text-[#5B50D6]">
                  ${collectingModal.installment.amount.toLocaleString('es-AR')}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Medio de Cobro *
                </label>
                <select
                  value={collectionMethod}
                  onChange={(e) => setCollectionMethod(e.target.value as any)}
                  className="w-full border border-slate-200 rounded-xl p-2.5 text-sm bg-white font-semibold text-slate-900"
                >
                  <option value="EFECTIVO">Efectivo</option>
                  <option value="TRANSFERENCIA">Transferencia Bancaria</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  N° de Comprobante / Referencia (Opcional)
                </label>
                <input
                  type="text"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="Ej: TRF-009281 o Recibo #104"
                  className="w-full border border-slate-200 rounded-xl p-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Comprobante PDF (Opcional, máx. 10 MB)
                </label>
                <label className="flex items-center justify-center gap-2 w-full border border-dashed border-slate-300 rounded-xl p-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4 text-[#5B50D6]" />
                  <span>{receiptFile ? receiptFile.name : 'Adjuntar recibo o comprobante PDF'}</span>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Observaciones de Auditoría (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={collectionNotes}
                  onChange={(e) => setCollectionNotes(e.target.value)}
                  placeholder="Notas internas sobre este cobro..."
                  className="w-full border border-slate-200 rounded-xl p-2.5 text-xs"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCollectingModal(null)}
                disabled={isSubmittingCollection}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmittingCollection}
                className="px-5 py-2 text-xs font-bold text-white bg-[#5B50D6] hover:bg-indigo-700 rounded-xl shadow-sm disabled:opacity-50"
              >
                {isSubmittingCollection ? 'Registrando...' : 'Confirmar Cobro'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};