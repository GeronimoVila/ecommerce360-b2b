import { apiClient } from './apiClient';
import type { CreditPlan, CreditPlanStatus, CustomerCreditStatus } from '../types/credit';

export interface PayInstallmentPayload {
  collection_method: 'EFECTIVO' | 'TRANSFERENCIA' | 'MP' | 'OTRO';
  transaction_ref?: string;
  receipt_url?: string;
  notes?: string;
}

export const CreditService = {
  getAll: async (params?: { status?: CreditPlanStatus | 'ALL'; search?: string }): Promise<CreditPlan[]> => {
    const response = await apiClient.get('credits', { params });
    return response.data.data || [];
  },

  getCustomerStatus: async (customerId: string): Promise<CustomerCreditStatus> => {
    const response = await apiClient.get(`credits/customer/${customerId}/status`);
    return response.data;
  },

  payInstallment: async (installmentId: string, payload: PayInstallmentPayload) => {
    const response = await apiClient.post(`credits/installments/${installmentId}/pay`, payload);
    return response.data;
  },

  uploadReceiptPdf: async (installmentId: string, file: File): Promise<string> => {
    const presignRes = await apiClient.post(`credits/installments/${installmentId}/receipt/presign`, {
      contentType: file.type || 'application/pdf',
      fileSize: file.size,
    });

    const { uploadUrl, publicUrl } = presignRes.data;

    await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf' },
      body: file,
    });

    return publicUrl;
  },
};