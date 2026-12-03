import { apiClient } from './apiClient';

export interface SellerScheduleConfig {
  enabled: boolean;
  timezone: string;
  days: number[];
  start_time: string;
  end_time: string;
}

export interface SellerScheduleEvaluation {
  config: SellerScheduleConfig;
  is_allowed_now: boolean;
  current_day: number;
  current_time: string;
  reason?: string;
}

export const SettingsService = {
  async getSellerSchedule(): Promise<SellerScheduleEvaluation> {
    const { data } = await apiClient.get<SellerScheduleEvaluation>('settings/seller-schedule');
    return data;
  },

  async updateSellerSchedule(
    payload: Partial<SellerScheduleConfig>
  ): Promise<SellerScheduleEvaluation & { message?: string }> {
    const { data } = await apiClient.put<SellerScheduleEvaluation & { message?: string }>(
      'settings/seller-schedule',
      payload
    );
    return data;
  },
};