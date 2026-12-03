import axios from 'axios';
import { apiClient } from './apiClient';
import type {
  GroupedCommission,
  LiquidatePayload,
  PayoutHistory,
  CommissionStatus,
  MyCommissionsResponse,
  MyPayoutItem,
} from '../types/commission';

export const CommissionService = {
  getAvailable: async (): Promise<GroupedCommission[]> => {
    const response = await apiClient.get('/commissions/available');
    return response.data.data;
  },

  liquidate: async (payload: LiquidatePayload): Promise<any> => {
    const response = await apiClient.post('/commissions/liquidate', payload);
    return response.data;
  },

  uploadDocument: async (payoutId: string, file: File): Promise<string> => {
    const presignRes = await apiClient.post<{
      uploadUrl: string;
      publicUrl: string;
    }>(`/commissions/payouts/${payoutId}/document/presign`, {
      contentType: file.type || 'application/pdf',
      fileSize: file.size,
    });

    await axios.put(presignRes.data.uploadUrl, file, {
      headers: {
        'Content-Type': 'application/pdf',
      },
    });

    await apiClient.patch(`/commissions/payouts/${payoutId}/document`, {
      document_url: presignRes.data.publicUrl,
    });

    return presignRes.data.publicUrl;
  },

  getPayouts: async (): Promise<PayoutHistory[]> => {
    const response = await apiClient.get('/commissions/payouts');
    return response.data.data;
  },

  getMyCommissions: async (status?: CommissionStatus): Promise<MyCommissionsResponse> => {
    const response = await apiClient.get('/commissions/my-commissions', {
      params: status ? { status } : undefined,
    });
    return response.data;
  },

  getMyPayouts: async (): Promise<MyPayoutItem[]> => {
    const response = await apiClient.get('/commissions/my-payouts');
    return response.data.data;
  },

  requestPayout: async (): Promise<{
    success: boolean;
    message: string;
    data: {
      available_amount: number;
      commissions_count: number;
      cbu_alias: string;
    };
  }> => {
    const response = await apiClient.post('/commissions/request-payout');
    return response.data;
  },
};