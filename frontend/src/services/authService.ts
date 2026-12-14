import api from './api';
import { warmable, warmGet } from './readCache';

import type {
  ApiMessageResponse,
  LoginResponse,
  MeResponse,
  RegisterResponse,
  RegistrationSettingsResponse,
  SiteConfigResponse,
} from '../types';
import type { ChangePasswordRequest, LoginRequest, RegisterRequest } from '../types';

const authService = {
  // Warmed at boot (index.tsx) so it runs beside the first page's reads, not before them.
  checkLogin: warmable((_args: [], options): Promise<MeResponse> => warmGet<MeResponse>('/me', options), () => ''),

  login: async (
    username: LoginRequest['username'],
    password: LoginRequest['password']
  ): Promise<LoginResponse> => {
    const response = await api.post<LoginResponse>('/login', { username, password });
    return response.data;
  },

  logout: async (): Promise<void> => {
    await api.post('/logout');
  },

  register: async (
    username: RegisterRequest['username'],
    password: RegisterRequest['password']
  ): Promise<RegisterResponse> => {
    const response = await api.post<RegisterResponse>('/register', { username, password });
    return response.data;
  },

  /**
   * AUTH-004: change the signed-in user's own password. On success every
   * other session of the user is signed out server-side (this session is
   * kept). A wrong current password rejects with 401.
   */
  changePassword: async (data: ChangePasswordRequest): Promise<ApiMessageResponse> => {
    const response = await api.put<ApiMessageResponse>('/profile/password', data);
    return response.data;
  },

  getRegistrationSettings: async (): Promise<RegistrationSettingsResponse> => {
    const response = await api.get<RegistrationSettingsResponse>('/settings/registration');
    return response.data;
  },

  // Warmed at boot too: SettingsProvider mounts only once /me has answered.
  getSiteConfig: warmable(
    (_args: [], options): Promise<SiteConfigResponse> => warmGet<SiteConfigResponse>('/site-config', options),
    () => '',
  ),
};

export default authService;
