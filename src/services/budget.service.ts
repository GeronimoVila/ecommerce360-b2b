import { apiClient } from './apiClient';

export interface BudgetCreateItem {
  productId: string;
  quantity: number;
}

export interface CreateBudgetPayload {
  items: BudgetCreateItem[];
  customerId?: string;
  paymentMethod?: 'MP' | 'MOBBEX' | 'TRANSFERENCIA' | 'CREDITO_CASA';
  installments?: number;
  downPayment?: number;
  downPaymentMethod?: 'EFECTIVO' | 'TRANSFERENCIA' | 'MP';
  creditNotes?: string;
}

export interface CreateBudgetResponse {
  success: boolean;
  message: string;
  budget?: {
    id: string;
    total_amount: number;
    expires_at: string;
  };
  order?: {
    id: string;
    total_amount: number;
  };
  credit_plan?: {
    id: string;
    installments_count: number;
    total_financed: number;
  };
}

export const BudgetService = {
  create: async (payload: CreateBudgetPayload): Promise<CreateBudgetResponse> => {
    const response = await apiClient.post('checkout/budget/create', payload);
    return response.data;
  }
};