import { apiClient } from './apiClient';

export type SupplierPaymentTerm =
  | 'ADVANCE'
  | 'CASH_ON_DELIVERY'
  | 'DAYS_15'
  | 'DAYS_30'
  | 'DAYS_60'
  | 'CUSTOM';

export interface SupplierFolderProductItem {
  product_id: string;
  notes?: string | null;
  sku: string;
  name: string;
  purchase_cost: number;
  base_price: number;
  physical_stock: number;
  is_active: boolean;
  image_url: string | null;
}

export interface SupplierFolder {
  id: string;
  supplier_id: string;
  name: string;
  brands?: string | null;
  description?: string | null;
  color?: string | null;
  products_count: number;
  products: SupplierFolderProductItem[];
}

export interface Supplier {
  id: string;
  name: string;
  tax_id?: string | null;
  contact_name?: string | null;
  email?: string | null;
  phone?: string | null;
  default_payment_term: SupplierPaymentTerm;
  default_credit_days?: number | null;
  notes?: string | null;
  is_active?: boolean;
  stats?: {
    folders_count: number;
    purchases_count: number;
    pending_debt: number;
    pending_deliveries: number;
    last_purchase_date: string | null;
  };
  folders: SupplierFolder[];
}

export interface CreateSupplierPayload {
  name: string;
  tax_id?: string;
  contact_name?: string;
  email?: string;
  phone?: string;
  default_payment_term?: SupplierPaymentTerm;
  default_credit_days?: number;
  notes?: string;
}

export interface FolderPayload {
  name: string;
  brands?: string;
  description?: string;
  color?: string;
  product_ids?: string[];
}

export const SupplierService = {
  getAll: async (): Promise<Supplier[]> => {
    const response = await apiClient.get('suppliers');
    return response.data;
  },

  create: async (data: CreateSupplierPayload): Promise<Supplier> => {
    const response = await apiClient.post('suppliers', data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateSupplierPayload>): Promise<Supplier> => {
    const response = await apiClient.patch(`suppliers/${id}`, data);
    return response.data;
  },

  createFolder: async (supplierId: string, data: FolderPayload): Promise<any> => {
    const response = await apiClient.post(`suppliers/${supplierId}/folders`, data);
    return response.data;
  },

  updateFolder: async (folderId: string, data: Partial<FolderPayload>): Promise<any> => {
    const response = await apiClient.patch(`suppliers/folders/${folderId}`, data);
    return response.data;
  },

  deleteFolder: async (folderId: string): Promise<void> => {
    await apiClient.delete(`suppliers/folders/${folderId}`);
  },
};