import { apiClient } from './apiClient';
import type {
  ManageableOrdersQuery,
  ManageableOrdersResponse,
  OrderStatus,
  ShipmentsQuery,
  ShipmentsResponse,
  UpdateShipmentSchedulePayload,
  DeliverySchedule,
  ShipmentLogisticsStatus,
} from '../types/order';

export const OrderService = {
  getManageableOrders: async (
    params: ManageableOrdersQuery = {}
  ): Promise<ManageableOrdersResponse> => {
    const cleanParams: Record<string, string | number> = {};

    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;
    if (params.status) cleanParams.status = params.status;
    if (params.attribution && params.attribution !== 'ALL') {
      cleanParams.attribution = params.attribution;
    }
    if (params.seller_id) cleanParams.seller_id = params.seller_id;
    if (params.search && params.search.trim() !== '') {
      cleanParams.search = params.search.trim();
    }

    const response = await apiClient.get<ManageableOrdersResponse>('orders/manage', {
      params: cleanParams,
    });
    return response.data;
  },

  updateOrderStatus: async (
    orderId: string,
    status: OrderStatus
  ): Promise<{
    success: boolean;
    message: string;
    data: {
      id: string;
      status: OrderStatus;
      allowed_next_statuses: OrderStatus[];
    };
  }> => {
    const response = await apiClient.patch(`orders/${orderId}/status`, { status });
    return response.data;
  },

  reportShippingIssue: async (
    orderId: string,
    reason: string
  ): Promise<{
    success: boolean;
    message: string;
  }> => {
    const response = await apiClient.post(`orders/${orderId}/shipping-issue`, { reason });
    return response.data;
  },

  getHomeDeliveryShipments: async (
    params: ShipmentsQuery = {}
  ): Promise<ShipmentsResponse> => {
    const cleanParams: Record<string, string | boolean> = {};

    if (params.logistics_status && params.logistics_status !== 'ALL') {
      cleanParams.logistics_status = params.logistics_status;
    }
    if (params.zone && params.zone.trim() !== '') {
      cleanParams.zone = params.zone.trim();
    }
    if (params.scheduled_date && params.scheduled_date.trim() !== '') {
      cleanParams.scheduled_date = params.scheduled_date.trim();
    }
    if (params.search && params.search.trim() !== '') {
      cleanParams.search = params.search.trim();
    }
    if (params.include_unpaid) {
      cleanParams.include_unpaid = true;
    }

    const response = await apiClient.get<ShipmentsResponse>('orders/shipments', {
      params: cleanParams,
    });
    return response.data;
  },

  updateShipmentSchedule: async (
    orderId: string,
    payload: UpdateShipmentSchedulePayload
  ): Promise<{
    success: boolean;
    message: string;
    data: {
      id: string;
      order_status: OrderStatus;
      logistics_status: ShipmentLogisticsStatus;
      delivery_schedule: DeliverySchedule;
    };
  }> => {
    const response = await apiClient.patch(`orders/${orderId}/shipment-schedule`, payload);
    return response.data;
  },
};