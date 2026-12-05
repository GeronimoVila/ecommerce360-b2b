export type OrderStatus = 'PENDING' | 'BUDGET' | 'PAID' | 'SHIPPED' | 'DELIVERED' | 'CANCELED';
export type OrderAttributionType = 'SELLER' | 'DIRECT';
export type PaymentMethod = 'MP' | 'MOBBEX' | 'TRANSFERENCIA' | 'CREDITO_CASA';

export interface ManageableOrderItem {
  id: string;
  product_id: string | null;
  sku: string;
  name: string;
  is_combo: boolean;
  image_url: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface ManageableOrder {
  id: string;
  order_number: string;
  status: OrderStatus;
  allowed_next_statuses: OrderStatus[];
  total_amount: number;
  discount_amount: number;
  coupon_code: string | null;
  payment_method: PaymentMethod;
  shipping_cp: string | null;
  shipping_address: Record<string, any> | string | null;
  created_at: string;
  updated_at: string;
  attribution_type: OrderAttributionType;
  seller: {
    id: string;
    name: string;
    ref_code: string;
    email: string | null;
  } | null;
  customer: {
    id: string | null;
    name: string;
    email: string | null;
    phone: string | null;
  };
  commission: {
    id: string;
    amount: number;
    status: 'PENDING_CLEARANCE' | 'AVAILABLE' | 'LIQUIDATED' | 'CANCELED';
  } | null;
  items: ManageableOrderItem[];
}

export interface ManageableOrdersQuery {
  page?: number;
  limit?: number;
  status?: OrderStatus | '';
  attribution?: 'ALL' | 'SELLER' | 'DIRECT';
  seller_id?: string;
  search?: string;
}

export interface ManageableOrdersResponse {
  success: boolean;
  data: ManageableOrder[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export type ShipmentLogisticsStatus =
  | 'PENDING_SCHEDULE'
  | 'SCHEDULED'
  | 'IN_TRANSIT'
  | 'DELIVERED';

export interface DeliverySchedule {
  status: ShipmentLogisticsStatus;
  scheduled_date: string | null;
  time_slot: string | null;
  driver_name: string | null;
  internal_note: string | null;
  coordinated_at: string | null;
  coordinated_by: string | null;
  delivered_at?: string | null;
}

export interface HomeDeliveryShipment {
  id: string;
  order_number: string;
  order_status: OrderStatus;
  payment_method: PaymentMethod;
  total_amount: number;
  created_at: string;
  updated_at: string;
  logistics_status: ShipmentLogisticsStatus;
  delivery_schedule: DeliverySchedule;
  recipient: {
    name: string;
    phone: string | null;
    email: string | null;
    dni: string | null;
  };
  address: {
    street: string;
    streetNumber: string;
    floorApartment: string | null;
    city: string;
    province: string;
    postalCode: string;
    preferredTimeSlot: string;
    notes: string | null;
  };
  advisor: {
    name: string;
    ref_code: string;
  } | null;
  items: Array<{
    id: string;
    sku: string;
    name: string;
    is_combo: boolean;
    image_url: string | null;
    quantity: number;
    unit_price: number;
  }>;
}

export interface ShipmentsQuery {
  logistics_status?: ShipmentLogisticsStatus | 'ALL';
  zone?: string;
  scheduled_date?: string;
  search?: string;
  include_unpaid?: boolean;
}

export interface ShipmentsResponse {
  success: boolean;
  kpis: {
    pending_schedule: number;
    scheduled: number;
    in_transit: number;
    delivered: number;
    total: number;
  };
  zones: string[];
  data: HomeDeliveryShipment[];
}

export interface UpdateShipmentSchedulePayload {
  scheduled_date?: string | null;
  time_slot?: string | null;
  driver_name?: string | null;
  internal_note?: string | null;
  logistics_status?: ShipmentLogisticsStatus;
  notify_customer?: boolean;
}