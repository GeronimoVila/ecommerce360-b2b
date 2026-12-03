export interface ProductImage {
  id: string;
  url: string;
  alt_text?: string | null;
  position: number;
  is_primary: boolean;
}

export interface TechnicalSpecItem {
  key: string;
  attr_key?: string;
  value: string;
}

export interface Product {
  is_combo: boolean;
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  technical_specs?: TechnicalSpecItem[] | null;
  base_price: number;
  purchase_cost: number;
  vat_rate: number;
  profit_margin: number;
  commission_rate: number;
  physical_stock: number;
  is_active: boolean;
  category_id: string;
  category?: {
    id: string;
    name: string;
    slug: string;
    path?: string;
  };
  images?: ProductImage[];
  created_at?: string;
  updated_at?: string;

  combo_parts?: {
    quantity: number;
    product: {
      sku: string;
      name: string;
      purchase_cost?: number;
      physical_stock?: number;
    };
  }[];
}

export interface ProductFormData {
  sku: string;
  name: string;
  description?: string | null;
  technical_specs?: TechnicalSpecItem[];
  category_id: string;
  purchase_cost: number;
  vat_rate: number;
  profit_margin: number;
  physical_stock: number;
  commission_rate: number;
}