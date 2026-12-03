import { apiClient } from './apiClient';
import type { SupplierPaymentTerm } from './supplier.service';

const BASE_PATH = 'products/restock';

export type SupplierPaymentStatus = 'PAID' | 'PENDING' | 'OVERDUE';
export type SupplierDeliveryStatus = 'PENDING' | 'DELIVERED';

export interface RestockPayload {
  supplier_id?: string;
  provider_name?: string;
  folder_id?: string;
  reference_document?: string;
  invoice_number?: string;
  purchase_date?: string;
  delivery_date?: string;
  delivery_status?: SupplierDeliveryStatus;
  payment_term?: SupplierPaymentTerm;
  payment_due_date?: string;
  payment_date?: string;
  payment_status?: SupplierPaymentStatus;
  notes?: string;
  items: { sku: string; quantity: number; unit_cost?: number }[];
}

export interface SupplierPurchaseRecord {
  id: string;
  supplier_id: string | null;
  provider: string;
  folder: {
    id: string;
    name: string;
    brands?: string | null;
    color?: string | null;
  } | null;
  invoice_number: string;
  document: string;
  document_url: string | null;
  purchase_date: string;
  delivery_date: string | null;
  delivery_status: SupplierDeliveryStatus;
  payment_term: SupplierPaymentTerm;
  payment_due_date: string | null;
  payment_date: string | null;
  payment_status: SupplierPaymentStatus;
  total_amount: number;
  notes: string | null;
  stock_applied: boolean;
  total_items_types: number;
  total_units: number;
  details: {
    product_id: string;
    sku: string;
    name: string;
    quantity_added: number;
    unit_cost: number;
    subtotal: number;
    stock_transition: string;
  }[];
}

export interface PurchasesHistoryResponse {
  data: SupplierPurchaseRecord[];
  kpis: {
    month_total: number;
    pending_payable_amount: number;
    overdue_count: number;
    pending_deliveries_count: number;
  };
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export const InventoryService = {
  processRestock: async (data: RestockPayload): Promise<any> => {
    const response = await apiClient.post(BASE_PATH, data);
    return response.data;
  },

  getHistory: async (params?: {
    page?: number;
    limit?: number;
    supplier_id?: string;
    folder_id?: string;
    payment_status?: SupplierPaymentStatus | '';
    delivery_status?: SupplierDeliveryStatus | '';
    search?: string;
  }): Promise<PurchasesHistoryResponse> => {
    const qs = new URLSearchParams();
    qs.set('page', String(params?.page || 1));
    qs.set('limit', String(params?.limit || 30));
    if (params?.supplier_id) qs.set('supplier_id', params.supplier_id);
    if (params?.folder_id) qs.set('folder_id', params.folder_id);
    if (params?.payment_status) qs.set('payment_status', params.payment_status);
    if (params?.delivery_status) qs.set('delivery_status', params.delivery_status);
    if (params?.search) qs.set('search', params.search);

    const response = await apiClient.get(`${BASE_PATH}/all?${qs.toString()}`);
    return response.data;
  },

  confirmDelivery: async (purchaseId: string, delivery_date?: string): Promise<any> => {
    const response = await apiClient.patch(`${BASE_PATH}/${purchaseId}/receive`, {
      delivery_date,
    });
    return response.data;
  },

  markAsPaid: async (purchaseId: string, payment_date?: string): Promise<any> => {
    const response = await apiClient.patch(`${BASE_PATH}/${purchaseId}/pay`, {
      payment_date,
    });
    return response.data;
  },

  uploadDocument: async (
    purchaseId: string,
    file: File
  ): Promise<{ document_url: string }> => {
    const presignRes = await apiClient.post<{
      uploadUrl: string;
      publicUrl: string;
    }>(`${BASE_PATH}/${purchaseId}/document/presign`, {
      contentType: file.type,
      fileSize: file.size,
    });

    const { uploadUrl, publicUrl } = presignRes.data;

    const uploadResponse = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/pdf',
      },
      body: file,
    });

    if (!uploadResponse.ok) {
      throw new Error('Fallo al subir el archivo PDF a Cloudflare R2.');
    }

    const attachRes = await apiClient.patch<{ document_url: string }>(
      `${BASE_PATH}/${purchaseId}/document`,
      { document_url: publicUrl }
    );

    return attachRes.data;
  },
};