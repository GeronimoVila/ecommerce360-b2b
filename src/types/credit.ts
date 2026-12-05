export type CreditPlanStatus = 'ACTIVE' | 'COMPLETED' | 'DEFAULTED' | 'CANCELED';
export type InstallmentStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELED';

export interface CreditInstallment {
  id: string;
  installment_number: number;
  amount: number;
  due_date: string;
  status: InstallmentStatus;
  paid_at: string | null;
  paid_amount: number | null;
  collection_method: string | null;
  transaction_ref: string | null;
  receipt_url: string | null;
  collected_by_user_id: string | null;
  notes: string | null;
}

export interface CreditPlan {
  id: string;
  order_id: string;
  order_number: string;
  status: CreditPlanStatus;
  base_order_amount: number;
  down_payment: number;
  down_payment_method: string | null;
  financed_principal: number;
  applied_coefficient: number;
  total_financed: number;
  paid_total: number;
  pending_total: number;
  installments_count: number;
  paid_count: number;
  overdue_count: number;
  notes: string | null;
  created_at: string;
  customer: {
    id: string;
    dni: string | null;
    name: string;
    email: string | null;
    phone: string | null;
  };
  authorized_seller: {
    id: string;
    name: string;
    ref_code: string;
  };
  items: Array<{
    name: string;
    sku: string;
    quantity: number;
    unit_price: number;
  }>;
  installments: CreditInstallment[];
}

export interface CustomerCreditStatus {
  success: boolean;
  customer_id: string;
  eligible: boolean;
  active_plans_count: number;
  overdue_installments_count: number;
  pending_debt: number;
}