import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ProductService } from '../../services/product.service';
import { BudgetService } from '../../services/budget.service';
import { PaymentRuleService, type PaymentRule, type RulePaymentMethod } from '../../services/payment-rule.service';
import { UserService, type CustomerLookupResult } from '../../services/user.service';
import { CreditService } from '../../services/credit.service';
import { SettingsService, type SellerScheduleEvaluation } from '../../services/settings.service';
import { useAuthStore } from '../../store/authStore';
import type { Product } from '../../types/product';
import type { CustomerCreditStatus } from '../../types/credit';
import {
  Calculator,
  Search,
  Plus,
  Trash2,
  Zap,
  CheckCircle2,
  Copy,
  Package,
  User,
  AlertCircle,
  Ban,
  X,
  Loader2,
  Clock,
  Landmark,
  ShieldAlert,
} from 'lucide-react';

interface CartItem {
  product: Product;
  quantity: number;
}

function getEffectiveStock(product: Product): number {
  const anyProduct = product as Product & {
    available_stock?: number;
    combo_parts?: Array<{
      quantity: number;
      product?: { physical_stock?: number };
    }>;
  };

  if (typeof anyProduct.available_stock === 'number') {
    return Math.max(0, anyProduct.available_stock);
  }

  if (product.is_combo) {
    if (!anyProduct.combo_parts || anyProduct.combo_parts.length === 0) {
      return 0;
    }
    const limits = anyProduct.combo_parts.map((part) => {
      const partStock = part.product?.physical_stock ?? 0;
      return part.quantity > 0 ? Math.floor(partStock / part.quantity) : 0;
    });
    return Math.max(0, Math.min(...limits));
  }

  return Math.max(0, product.physical_stock ?? 0);
}

function resolveApplicableRule(
  product: Product,
  rules: PaymentRule[],
  paymentMethod: RulePaymentMethod,
  installments: number
): PaymentRule | null {
  const matching = rules.filter(
    (r) =>
      r.is_active &&
      r.payment_method === paymentMethod &&
      Number(r.installments) === Number(installments)
  );

  if (matching.length === 0) return null;

  const productRule = matching.find((r) => r.product_id === product.id);
  if (productRule) return productRule;

  if (product.category_id) {
    const categoryRule = matching.find((r) => r.category_id === product.category_id);
    if (categoryRule) return categoryRule;
  }

  const globalRule = matching.find((r) => r.is_global);
  return globalRule || null;
}

export const CreateBudgetPage = () => {
  const { user } = useAuthStore();
  const isSeller = user?.role === 'SELLER';

  const [scheduleEval, setScheduleEval] = useState<SellerScheduleEvaluation | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [paymentRules, setPaymentRules] = useState<PaymentRule[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyInStock, setOnlyInStock] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'MP' | 'MOBBEX' | 'TRANSFERENCIA'>('MP');
  const [installments, setInstallments] = useState<number>(1);

  const [isHouseCreditEnabled, setIsHouseCreditEnabled] = useState(false);
  const [creditInstallments, setCreditInstallments] = useState<number>(3);
  const [downPaymentInput, setDownPaymentInput] = useState<string>('');
  const [downPaymentMethod, setDownPaymentMethod] = useState<'EFECTIVO' | 'TRANSFERENCIA' | 'MP'>('EFECTIVO');
  const [creditNotes, setCreditNotes] = useState<string>('');
  const [customerCreditStatus, setCustomerCreditStatus] = useState<CustomerCreditStatus | null>(null);
  const [isCheckingCreditStatus, setIsCheckingCreditStatus] = useState(false);

  const [dniInput, setDniInput] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerLookupResult | null>(null);
  const [isSearchingCustomer, setIsSearchingCustomer] = useState(false);
  const [customerLookupError, setCustomerLookupError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdBudget, setCreatedBudget] = useState<{
    id: string;
    total: number;
    expiresAt?: string;
    paymentMethod: string;
    installments: number;
    isHouseCredit?: boolean;
    downPayment?: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const B2C_URL = import.meta.env.VITE_B2C_URL || 'http://localhost:3000';
  const isOutOfSchedule = Boolean(isSeller && scheduleEval && !scheduleEval.is_allowed_now);

  useEffect(() => {
    Promise.all([
      ProductService.getPosCatalog('simple'),
      PaymentRuleService.getAll().catch(() => [] as PaymentRule[]),
      SettingsService.getSellerSchedule().catch(() => null),
    ])
      .then(([res, rules, sched]: [any, PaymentRule[], SellerScheduleEvaluation | null]) => {
        let extractedProducts: Product[] = [];

        if (Array.isArray(res)) {
          extractedProducts = res;
        } else if (typeof res === 'object' && res !== null) {
          const obj = res as Record<string, unknown>;
          if (Array.isArray(obj.data)) {
            extractedProducts = obj.data as Product[];
          } else if (Array.isArray(obj.products)) {
            extractedProducts = obj.products as Product[];
          }
        }

        const activeRules = Array.isArray(rules) ? rules.filter((r) => r.is_active) : [];
        setProducts(extractedProducts.filter((p) => p && p.is_active));
        setPaymentRules(activeRules);
        setScheduleEval(sched);

        const firstCreditRule = activeRules
          .filter((r) => r.payment_method === 'CREDITO_CASA')
          .sort((a, b) => Number(a.installments) - Number(b.installments))[0];
        if (firstCreditRule) {
          setCreditInstallments(Number(firstCreditRule.installments));
        }
      })
      .catch((err) => {
        console.error('[POS] Error cargando catálogo de productos:', err);
        setProducts([]);
      })
      .finally(() => setIsLoadingProducts(false));
  }, []);

  useEffect(() => {
    if (!selectedCustomer?.id) {
      setCustomerCreditStatus(null);
      return;
    }

    setIsCheckingCreditStatus(true);
    CreditService.getCustomerStatus(selectedCustomer.id)
      .then((status) => setCustomerCreditStatus(status))
      .catch(() => setCustomerCreditStatus(null))
      .finally(() => setIsCheckingCreditStatus(false));
  }, [selectedCustomer?.id]);

  const safeProducts = Array.isArray(products) ? products : [];

  const filteredProducts = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return safeProducts.filter((p) => {
      if (!p) return false;
      const stock = getEffectiveStock(p);
      if (onlyInStock && stock <= 0) return false;

      if (!term) return true;
      const name = p.name ? String(p.name).toLowerCase() : '';
      const sku = p.sku ? String(p.sku).toLowerCase() : '';
      return name.includes(term) || sku.includes(term);
    });
  }, [safeProducts, searchTerm, onlyInStock]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.product.id, item.quantity);
    }
    return map;
  }, [cart]);

  const stockIssues = useMemo(() => {
    return cart.filter((item) => {
      const available = getEffectiveStock(item.product);
      return available <= 0 || item.quantity > available;
    });
  }, [cart]);

  const houseCreditPlans = useMemo(() => {
    const byInstallments = new Map<number, PaymentRule>();
    for (const r of paymentRules) {
      if (r.is_active && r.payment_method === 'CREDITO_CASA') {
        const count = Number(r.installments);
        if (!byInstallments.has(count) || r.is_global) {
          byInstallments.set(count, r);
        }
      }
    }

    return Array.from(byInstallments.entries())
      .sort(([a], [b]) => a - b)
      .map(([count, rule]) => {
        const coeff = Number(rule.coefficient);
        const pct = Math.round((coeff - 1) * 10000) / 100;
        const label =
          coeff === 1
            ? `${count} ${count === 1 ? 'cuota' : 'cuotas'} sin interés`
            : coeff > 1
            ? `${count} ${count === 1 ? 'cuota' : 'cuotas'} (+${pct}% interés)`
            : `${count} ${count === 1 ? 'cuota' : 'cuotas'} (-${Math.abs(pct)}% DTO)`;
        return { installments: count, coefficient: coeff, label };
      });
  }, [paymentRules]);

  const availableInstallmentOptions = useMemo(() => {
    if (paymentMethod === 'TRANSFERENCIA') {
      return [{ installments: 1, label: '1 pago (Contado / Transferencia)' }];
    }

    const planSet = new Set<number>([1]);
    for (const rule of paymentRules) {
      if (rule.is_active && rule.payment_method === paymentMethod && Number(rule.installments) > 1) {
        planSet.add(Number(rule.installments));
      }
    }

    return Array.from(planSet)
      .sort((a, b) => a - b)
      .map((count) => {
        if (count === 1) {
          return { installments: 1, label: '1 pago' };
        }
        const globalRule = paymentRules.find(
          (r) =>
            r.is_active &&
            r.is_global &&
            r.payment_method === paymentMethod &&
            Number(r.installments) === count
        );
        if (globalRule) {
          const coeff = Number(globalRule.coefficient);
          if (coeff === 1) {
            return { installments: count, label: `${count} cuotas sin interés` };
          }
          if (coeff > 1) {
            const pct = Math.round((coeff - 1) * 10000) / 100;
            return { installments: count, label: `${count} cuotas (+${pct}% recargo)` };
          }
          const discountPct = Math.round((1 - coeff) * 10000) / 100;
          return { installments: count, label: `${count} cuotas (-${discountPct}% OFF)` };
        }
        return { installments: count, label: `${count} cuotas (según regla activa)` };
      });
  }, [paymentMethod, paymentRules]);

  const handlePaymentMethodChange = (nextMethod: 'MP' | 'MOBBEX' | 'TRANSFERENCIA') => {
    setPaymentMethod(nextMethod);
    if (nextMethod === 'TRANSFERENCIA') {
      setInstallments(1);
      return;
    }

    const hasSamePlan = paymentRules.some(
      (r) =>
        r.is_active &&
        r.payment_method === nextMethod &&
        Number(r.installments) === installments
    );
    if (!hasSamePlan) {
      setInstallments(1);
    }
  };

  const pricingSummary = useMemo(() => {
    let baseTotal = 0;
    for (const item of cart) {
      const basePrice = Number(item.product?.base_price) || 0;
      baseTotal += basePrice * item.quantity;
    }
    baseTotal = Math.round(baseTotal * 100) / 100;

    if (isHouseCreditEnabled) {
      const parsedDownPayment = Math.max(0, Math.round((Number(downPaymentInput) || 0) * 100) / 100);
      const financedPrincipal = Math.max(0, Math.round((baseTotal - parsedDownPayment) * 100) / 100);
      const selectedPlan = houseCreditPlans.find((p) => p.installments === creditInstallments);
      const coeff = selectedPlan ? selectedPlan.coefficient : 1;
      const totalFinanced = Math.round(financedPrincipal * coeff * 100) / 100;
      const finalTotal = Math.round((parsedDownPayment + totalFinanced) * 100) / 100;
      const delta = Math.round((finalTotal - baseTotal) * 100) / 100;
      const installmentAmount =
        creditInstallments > 0 ? Math.round((totalFinanced / creditInstallments) * 100) / 100 : totalFinanced;

      return {
        baseTotal,
        finalTotal,
        delta,
        installmentAmount,
        downPayment: parsedDownPayment,
        financedPrincipal,
        totalFinanced,
      };
    }

    let finalTotal = 0;
    for (const item of cart) {
      const basePrice = Number(item.product?.base_price) || 0;
      const rule = resolveApplicableRule(item.product, paymentRules, paymentMethod, installments);
      const coeff = rule ? Number(rule.coefficient) : 1;
      const effectiveUnitPrice = Math.round(basePrice * coeff * 100) / 100;
      finalTotal += effectiveUnitPrice * item.quantity;
    }

    finalTotal = Math.round(finalTotal * 100) / 100;
    const delta = Math.round((finalTotal - baseTotal) * 100) / 100;
    const installmentAmount =
      installments > 1 ? Math.round((finalTotal / installments) * 100) / 100 : finalTotal;

    return {
      baseTotal,
      finalTotal,
      delta,
      installmentAmount,
      downPayment: 0,
      financedPrincipal: finalTotal,
      totalFinanced: finalTotal,
    };
  }, [
    cart,
    paymentRules,
    paymentMethod,
    installments,
    isHouseCreditEnabled,
    downPaymentInput,
    houseCreditPlans,
    creditInstallments,
  ]);

  const handleAddToCart = (product: Product) => {
    setErrorMsg(null);
    const availableStock = getEffectiveStock(product);

    if (availableStock <= 0) {
      setErrorMsg(`El producto "${product.name}" no tiene stock disponible.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= availableStock) {
          setErrorMsg(`Alcanzaste el stock máximo disponible (${availableStock} un.) para "${product.name}".`);
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (productId: string, rawQuantity: number) => {
    setErrorMsg(null);
    if (rawQuantity <= 0) {
      handleRemoveItem(productId);
      return;
    }

    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const maxStock = getEffectiveStock(item.product);
        if (maxStock <= 0) {
          setErrorMsg(`"${item.product.name}" se quedó sin stock disponible.`);
          return item;
        }
        if (rawQuantity > maxStock) {
          setErrorMsg(`Solo hay ${maxStock} unidades disponibles de "${item.product.name}".`);
          return { ...item, quantity: maxStock };
        }
        return { ...item, quantity: rawQuantity };
      })
    );
  };

  const handleRemoveItem = (productId: string) => {
    setErrorMsg(null);
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleSearchCustomerByDni = async () => {
    const cleanDni = dniInput.replace(/\D/g, '').trim();
    setCustomerLookupError(null);

    if (cleanDni.length < 7 || cleanDni.length > 11) {
      setCustomerLookupError('Ingresá un DNI válido (7 a 11 dígitos sin puntos).');
      return;
    }

    setIsSearchingCustomer(true);
    try {
      const customer = await UserService.findCustomerByDni(cleanDni);
      setSelectedCustomer(customer);
      setDniInput('');
    } catch (err: any) {
      setSelectedCustomer(null);
      const msg = err.response?.data?.error || 'No se encontró ningún cliente con ese DNI.';
      setCustomerLookupError(msg);
    } finally {
      setIsSearchingCustomer(false);
    }
  };

  const handleCreateBudget = async () => {
    setErrorMsg(null);

    if (isOutOfSchedule) {
      setErrorMsg(
        scheduleEval?.reason ||
          'Fuera de horario operativo para vendedores. No es posible generar nuevos pedidos.'
      );
      return;
    }

    if (cart.length === 0) {
      setErrorMsg('Debes agregar al menos un producto al pedido.');
      return;
    }

    if (stockIssues.length > 0) {
      const names = stockIssues.map((i) => i.product.name).join(', ');
      setErrorMsg(`Corrige el stock antes de continuar: ${names}.`);
      return;
    }

    if (isHouseCreditEnabled) {
      if (!selectedCustomer) {
        setErrorMsg('Para habilitar Crédito de la Casa debes buscar y asignar un cliente por DNI.');
        return;
      }
      if (customerCreditStatus && !customerCreditStatus.eligible) {
        setErrorMsg('El cliente posee cuotas vencidas impagas. No se puede habilitar un nuevo crédito.');
        return;
      }
      if (houseCreditPlans.length === 0) {
        setErrorMsg('No hay planes de Crédito de la Casa configurados por Administración.');
        return;
      }
      if (pricingSummary.downPayment >= pricingSummary.baseTotal) {
        setErrorMsg('La entrega inicial no puede ser igual o mayor al total de la compra.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (isHouseCreditEnabled && selectedCustomer) {
        const res = await BudgetService.create({
          items: cart.map((item) => ({ productId: item.product.id, quantity: item.quantity })),
          paymentMethod: 'CREDITO_CASA',
          installments: creditInstallments,
          customerId: selectedCustomer.id,
          downPayment: pricingSummary.downPayment,
          downPaymentMethod,
          creditNotes: creditNotes.trim() || undefined,
        });

        setCreatedBudget({
          id: res.order?.id || '',
          total: Number(res.order?.total_amount) || pricingSummary.finalTotal,
          paymentMethod: 'CREDITO_CASA',
          installments: creditInstallments,
          isHouseCredit: true,
          downPayment: pricingSummary.downPayment,
        });
      } else {
        const effectiveInstallments = paymentMethod === 'TRANSFERENCIA' ? 1 : installments;
        const res = await BudgetService.create({
          items: cart.map((item) => ({ productId: item.product.id, quantity: item.quantity })),
          paymentMethod,
          installments: effectiveInstallments,
          customerId: selectedCustomer?.id || undefined,
        });

        setCreatedBudget({
          id: res.budget!.id,
          total: Number(res.budget!.total_amount) || 0,
          expiresAt: res.budget!.expires_at,
          paymentMethod,
          installments: effectiveInstallments,
          isHouseCredit: false,
        });
      }

      setCart([]);
      setSelectedCustomer(null);
      setCustomerCreditStatus(null);
      setDniInput('');
      setDownPaymentInput('');
      setCreditNotes('');
      setCustomerLookupError(null);
    } catch (error: any) {
      console.error('[POS Budget] Error:', error);
      const apiErr = error.response?.data?.details || error.response?.data?.error;
      if (error.response?.data?.code === 'SELLER_OUT_OF_SCHEDULE') {
        SettingsService.getSellerSchedule()
          .then((fresh) => setScheduleEval(fresh))
          .catch(() => {});
      }
      setErrorMsg(apiErr || 'Error al generar el presupuesto o venta financiada.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const checkoutLink =
    createdBudget && !createdBudget.isHouseCredit
      ? `${B2C_URL}/checkout/budget/${createdBudget.id}`
      : '';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(checkoutLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isCreditBlockedByArrears = Boolean(
    isHouseCreditEnabled && customerCreditStatus && !customerCreditStatus.eligible
  );

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 bg-[#F8FAFC] min-h-full font-sans text-slate-900">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-[#5B50D6] flex items-center justify-center shrink-0">
            <Calculator className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Armador de Presupuestos y Ventas Asistidas
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Genera links de pago online o habilita Crédito de la Casa en cuotas para clientes habituales.
            </p>
          </div>
        </div>
      </div>

      {isOutOfSchedule && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 text-amber-950 px-5 py-4 rounded-2xl flex items-start gap-3.5 shadow-sm"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
            <Clock className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-amber-900">
              Carga de nuevos pedidos deshabilitada fuera de horario
            </p>
            <p className="text-xs text-amber-800 leading-relaxed">
              {scheduleEval?.reason ||
                'La creación de nuevos pedidos está restringida al horario operativo configurado por el administrador.'}
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs underline hover:text-rose-900"
          >
            Cerrar
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Buscar por nombre, marca o SKU..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-12 py-3 text-sm border border-slate-200 rounded-xl bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] outline-none transition-colors shadow-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 text-xs font-semibold text-slate-700 cursor-pointer select-none hover:bg-slate-100/70 transition-colors">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
                className="rounded border-slate-300 text-[#5B50D6] focus:ring-[#5B50D6]"
              />
              Solo con stock
            </label>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 min-h-100 max-h-162.5 overflow-y-auto">
            {isLoadingProducts ? (
              <div className="p-16 flex justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#5B50D6]"></div>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="p-16 text-center text-slate-400 font-medium flex flex-col items-center gap-3">
                <Package className="w-8 h-8 text-slate-300" />
                No se encontraron productos disponibles en el catálogo.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredProducts.map((product) => {
                  const basePrice = Number(product.base_price) || 0;
                  const stock = getEffectiveStock(product);
                  const inCartQty = cartQtyMap.get(product.id) ?? 0;
                  const remainingStock = Math.max(0, stock - inCartQty);
                  const isOutOfStock = stock <= 0;
                  const isMaxReached = !isOutOfStock && remainingStock === 0;

                  return (
                    <div
                      key={product.id}
                      className={`border rounded-2xl p-4 flex flex-col justify-between transition-all ${
                        isOutOfStock
                          ? 'border-slate-200/80 bg-slate-50/70 opacity-75'
                          : 'border-slate-200 bg-white hover:border-[#5B50D6]/40 hover:shadow-md'
                      }`}
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2">
                          <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-bold border border-slate-200">
                            {product.sku}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                              isOutOfStock
                                ? 'bg-rose-50 text-rose-700 border border-rose-200/60'
                                : remainingStock <= 3
                                ? 'bg-amber-50 text-amber-700 border border-amber-200/60'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isOutOfStock
                                  ? 'bg-rose-500'
                                  : remainingStock <= 3
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              }`}
                            ></span>
                            {isOutOfStock ? 'Sin stock' : `${remainingStock} disp.`}
                          </span>
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm mt-2 line-clamp-2">{product.name}</h4>
                      </div>

                      <div className="mt-4 flex justify-between items-end pt-3 border-t border-slate-100">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Precio Base
                          </span>
                          <span className="font-mono font-extrabold text-[#5B50D6] text-base">
                            ${basePrice.toLocaleString()}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddToCart(product)}
                          disabled={isOutOfStock || isMaxReached}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1 ${
                            isOutOfStock || isMaxReached
                              ? 'bg-slate-200 text-slate-500 cursor-not-allowed shadow-none'
                              : 'bg-[#1A1D27] text-white hover:bg-slate-800 active:scale-95'
                          }`}
                        >
                          {isOutOfStock ? (
                            <>
                              <Ban className="w-3.5 h-3.5" /> Sin stock
                            </>
                          ) : isMaxReached ? (
                            'Tope en carrito'
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" /> Agregar
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">Detalle del Pedido</h2>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCart([]);
                      setErrorMsg(null);
                    }}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Limpiar todo
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="p-10 text-center text-slate-400 text-xs italic bg-slate-50/50 rounded-xl border border-slate-100">
                  El carrito está vacío. Haz clic en "+ Agregar" en los productos con stock disponible.
                </div>
              ) : (
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {cart.map((item) => {
                    const price = Number(item.product?.base_price) || 0;
                    const maxStock = getEffectiveStock(item.product);
                    const hasIssue = maxStock <= 0 || item.quantity > maxStock;

                    return (
                      <div
                        key={item.product.id}
                        className={`flex justify-between items-center p-3 rounded-xl border ${
                          hasIssue
                            ? 'bg-rose-50/70 border-rose-200'
                            : 'bg-slate-50/70 border-slate-100'
                        }`}
                      >
                        <div className="flex-1 pr-2">
                          <p className="text-xs font-bold text-slate-900 line-clamp-1">{item.product.name}</p>
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                            ${price.toLocaleString()} c/u · Máx: {maxStock} un.
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={maxStock > 0 ? maxStock : 1}
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateQuantity(item.product.id, parseInt(e.target.value, 10) || 0)
                            }
                            className="w-16 border border-slate-200 rounded-lg p-1.5 text-center text-xs font-bold bg-white font-mono shadow-sm"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.product.id)}
                            className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 space-y-4">
              <div className="p-3.5 rounded-xl border border-indigo-200/80 bg-indigo-50/40 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#5B50D6] text-white flex items-center justify-center shrink-0">
                    <Landmark className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">Habilitar Crédito de la Casa</p>
                    <p className="text-[11px] text-slate-500">
                      Financiación propia en cuotas para clientes frecuentes
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isHouseCreditEnabled}
                  onClick={() => {
                    setIsHouseCreditEnabled((prev) => !prev);
                    setErrorMsg(null);
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                    isHouseCreditEnabled ? 'bg-[#5B50D6]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      isHouseCreditEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {isHouseCreditEnabled ? (
                <div className="p-4 rounded-xl border border-indigo-200 bg-white space-y-3.5 shadow-sm">
                  {houseCreditPlans.length === 0 ? (
                    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-3 rounded-lg font-medium">
                      Administración aún no configuró planes de cuotas para <strong>CREDITO_CASA</strong> en Reglas de Pago.
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                          Plan de Cuotas (Configurado por Admin) *
                        </label>
                        <select
                          value={creditInstallments}
                          onChange={(e) => setCreditInstallments(Number(e.target.value))}
                          className="w-full border border-slate-200 rounded-xl p-2.5 text-sm bg-white font-semibold text-slate-900"
                        >
                          {houseCreditPlans.map((plan) => (
                            <option key={plan.installments} value={plan.installments}>
                              {plan.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                            Entrega Inicial ($)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="100"
                            placeholder="0"
                            value={downPaymentInput}
                            onChange={(e) => setDownPaymentInput(e.target.value)}
                            className="w-full border border-slate-200 rounded-xl p-2.5 text-sm font-mono bg-slate-50/50 focus:bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                            Medio del Anticipo
                          </label>
                          <select
                            value={downPaymentMethod}
                            onChange={(e) => setDownPaymentMethod(e.target.value as any)}
                            disabled={!downPaymentInput || Number(downPaymentInput) <= 0}
                            className="w-full border border-slate-200 rounded-xl p-2.5 text-sm bg-white font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                          >
                            <option value="EFECTIVO">Efectivo</option>
                            <option value="TRANSFERENCIA">Transferencia</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                          Nota de Auditoría / Condiciones (Opcional)
                        </label>
                        <input
                          type="text"
                          value={creditNotes}
                          onChange={(e) => setCreditNotes(e.target.value)}
                          placeholder="Ej: Cliente habitual del local, vence los 10 de cada mes"
                          className="w-full border border-slate-200 rounded-xl p-2.5 text-xs"
                        />
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                      Método de Pago
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => handlePaymentMethodChange(e.target.value as any)}
                      className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-white font-semibold text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] shadow-sm"
                    >
                      <option value="MP">Mercado Pago (MP)</option>
                      <option value="MOBBEX">Mobbex</option>
                      <option value="TRANSFERENCIA">Transferencia Bancaria</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                      Plan de Cuotas
                    </label>
                    <select
                      value={installments}
                      disabled={paymentMethod === 'TRANSFERENCIA'}
                      onChange={(e) => setInstallments(Number(e.target.value) || 1)}
                      className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-white font-semibold text-slate-900 focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] shadow-sm disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      {availableInstallmentOptions.map((opt) => (
                        <option key={opt.installments} value={opt.installments}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  {isHouseCreditEnabled
                    ? 'Cliente B2C por DNI (Obligatorio para Crédito) *'
                    : 'Cliente B2C por DNI (Opcional)'}
                </label>

                {selectedCustomer ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-950">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">
                          {selectedCustomer.first_name} {selectedCustomer.last_name}
                        </p>
                        <p className="text-[11px] text-emerald-800 font-mono truncate">
                          DNI {selectedCustomer.dni} · {selectedCustomer.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomer(null);
                          setCustomerCreditStatus(null);
                          setCustomerLookupError(null);
                        }}
                        title="Quitar cliente asignado"
                        className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 hover:text-rose-600 transition-colors shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {isCheckingCreditStatus ? (
                      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Verificando historial crediticio...
                      </p>
                    ) : (
                      customerCreditStatus && (
                        <div
                          className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                            customerCreditStatus.eligible
                              ? 'bg-slate-50 border-slate-200 text-slate-700'
                              : 'bg-rose-50 border-rose-200 text-rose-800 font-semibold'
                          }`}
                        >
                          {customerCreditStatus.eligible ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>
                                Sin cuotas vencidas. Créditos activos: {customerCreditStatus.active_plans_count} (Saldo: $
                                {customerCreditStatus.pending_debt.toLocaleString('es-AR')})
                              </span>
                            </>
                          ) : (
                            <>
                              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                              <span>
                                Bloqueado: posee {customerCreditStatus.overdue_installments_count} cuota(s) vencida(s) por $
                                {customerCreditStatus.pending_debt.toLocaleString('es-AR')}.
                              </span>
                            </>
                          )}
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                          <User className="w-4 h-4" />
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="Ingresá DNI sin puntos (ej. 35123456)"
                          value={dniInput}
                          onChange={(e) => {
                            setDniInput(e.target.value.replace(/\D/g, ''));
                            if (customerLookupError) setCustomerLookupError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSearchCustomerByDni();
                            }
                          }}
                          className="w-full pl-10 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-[#5B50D6]/20 focus:border-[#5B50D6] font-mono shadow-sm"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleSearchCustomerByDni}
                        disabled={isSearchingCustomer || !dniInput.trim()}
                        className="px-4 py-2.5 rounded-xl bg-[#1A1D27] text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 shrink-0"
                      >
                        {isSearchingCustomer ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Search className="w-3.5 h-3.5" />
                        )}
                        Buscar
                      </button>
                    </div>

                    {customerLookupError && (
                      <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {customerLookupError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-indigo-50/50 border border-indigo-100 p-4 rounded-2xl space-y-2">
                {isHouseCreditEnabled && pricingSummary.downPayment > 0 && (
                  <>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Subtotal de lista:</span>
                      <span className="font-mono">${pricingSummary.baseTotal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-xs font-semibold text-emerald-700">
                      <span>Entrega inicial ({downPaymentMethod}):</span>
                      <span className="font-mono">-${pricingSummary.downPayment.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Saldo a financiar:</span>
                      <span className="font-mono">${pricingSummary.financedPrincipal.toLocaleString()}</span>
                    </div>
                  </>
                )}

                {pricingSummary.delta !== 0 && (
                  <div
                    className={`flex justify-between text-xs font-bold ${
                      pricingSummary.delta < 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    <span>
                      {pricingSummary.delta < 0
                        ? 'Descuento por medio de pago:'
                        : `Interés financiación (${isHouseCreditEnabled ? creditInstallments : installments} cuotas):`}
                    </span>
                    <span className="font-mono">
                      {pricingSummary.delta < 0
                        ? `-$${Math.abs(pricingSummary.delta).toLocaleString()}`
                        : `+$${pricingSummary.delta.toLocaleString()}`}
                    </span>
                  </div>
                )}

                <div className="flex justify-between items-center pt-1">
                  <div>
                    <span className="text-xs font-bold text-indigo-900 block">
                      {isHouseCreditEnabled ? 'TOTAL OPERACIÓN CRÉDITO' : 'TOTAL PRESUPUESTO'}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {isHouseCreditEnabled
                        ? `${creditInstallments} cuotas de $${pricingSummary.installmentAmount.toLocaleString()}`
                        : installments > 1
                        ? `${installments} cuotas de $${pricingSummary.installmentAmount.toLocaleString()}`
                        : 'Impuestos y logística incluidos'}
                    </span>
                  </div>
                  <span className="text-2xl font-black text-[#5B50D6] font-mono">
                    ${pricingSummary.finalTotal.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCreateBudget}
                disabled={
                  isOutOfSchedule ||
                  cart.length === 0 ||
                  isSubmitting ||
                  stockIssues.length > 0 ||
                  isCreditBlockedByArrears ||
                  (isHouseCreditEnabled && (!selectedCustomer || houseCreditPlans.length === 0))
                }
                className="w-full bg-[#5B50D6] text-white py-3.5 rounded-xl font-bold shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 text-sm"
              >
                {isOutOfSchedule ? (
                  <>
                    <Clock className="w-4 h-4" /> Fuera de Horario Operativo
                  </>
                ) : isSubmitting ? (
                  'Procesando...'
                ) : isHouseCreditEnabled ? (
                  <>
                    <Landmark className="w-4 h-4" /> Confirmar Venta con Crédito de la Casa
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 fill-current" /> Generar Presupuesto Oficial
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {createdBudget && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
            <div className="bg-[#1A1D27] p-6 text-white text-center relative">
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-3 border border-emerald-500/30">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-extrabold">
                {createdBudget.isHouseCredit
                  ? '¡Venta con Crédito de la Casa Registrada!'
                  : '¡Presupuesto Creado!'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {createdBudget.isHouseCredit
                  ? 'El stock fue descontado y el plan de cuotas quedó activo para cobranza y auditoría.'
                  : 'El enlace de pago estará activo durante las próximas 48 horas.'}
              </p>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl space-y-2.5">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>{createdBudget.isHouseCredit ? 'ID Orden:' : 'ID Presupuesto:'}</span>
                  <span className="font-mono font-bold text-slate-900">{createdBudget.id}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Condición elegida:</span>
                  <span className="font-bold text-slate-900">
                    {createdBudget.isHouseCredit ? 'Crédito de la Casa' : createdBudget.paymentMethod}
                    {createdBudget.installments > 1 ? ` · ${createdBudget.installments} cuotas` : ''}
                  </span>
                </div>
                {createdBudget.isHouseCredit && (createdBudget.downPayment || 0) > 0 && (
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Entrega Inicial Recibida:</span>
                    <span className="font-mono font-bold text-emerald-700">
                      ${createdBudget.downPayment?.toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Monto Total:</span>
                  <span className="font-mono font-bold text-[#5B50D6] text-sm">
                    ${createdBudget.total.toLocaleString()}
                  </span>
                </div>
                {createdBudget.expiresAt && (
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Expira el:</span>
                    <span className="font-bold text-amber-600">
                      {new Date(createdBudget.expiresAt).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              {createdBudget.isHouseCredit ? (
                <div className="pt-2 flex justify-between items-center gap-3">
                  <Link
                    to="/portal/credits"
                    className="px-5 py-2.5 bg-[#5B50D6] text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors"
                  >
                    Ir a Créditos de la Casa
                  </Link>
                  <button
                    type="button"
                    onClick={() => setCreatedBudget(null)}
                    className="px-6 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-200 transition-colors"
                  >
                    Cerrar y Crear Otro
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                      Enlace de Pago para el Cliente
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={checkoutLink}
                        className="w-full border border-slate-200 rounded-xl p-3 text-xs font-mono bg-slate-50 text-slate-700 shadow-sm"
                      />
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="whitespace-nowrap px-5 py-3 bg-[#1A1D27] text-white font-bold text-xs rounded-xl hover:bg-slate-800 transition-colors shadow-sm flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" /> {copied ? '¡Copiado!' : 'Copiar'}
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setCreatedBudget(null)}
                      className="px-6 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-200 transition-colors"
                    >
                      Cerrar y Crear Otro
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};