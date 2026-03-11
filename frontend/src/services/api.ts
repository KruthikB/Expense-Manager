import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:8001';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth APIs
export const authAPI = {
  register: (phone: string, password: string, name: string) =>
    api.post('/auth/register', { phone, password, name }),
  login: (phone: string, password: string) =>
    api.post('/auth/login', { phone, password }),
  getMe: () => api.get('/auth/me'),
};

// Trip APIs
export const tripAPI = {
  create: (data: {
    name: string;
    description?: string;
    budget: number;
    currency?: string;
    start_date?: string;
    end_date?: string;
  }) => api.post('/trips', data),
  getAll: () => api.get('/trips'),
  getById: (tripId: string) => api.get(`/trips/${tripId}`),
  update: (tripId: string, data: any) => api.put(`/trips/${tripId}`, data),
  delete: (tripId: string) => api.delete(`/trips/${tripId}`),
  join: (joinCode: string) => api.post(`/trips/join?join_code=${joinCode}`),
  addParticipant: (tripId: string, userId: string, name: string) =>
    api.post(`/trips/${tripId}/participants`, { user_id: userId, name }),
};

// Expense APIs
export const expenseAPI = {
  create: (data: {
    trip_id: string;
    amount: number;
    description: string;
    category: string;
    date: string;
    payer_id: string;
    split_among: string[];
  }) => api.post('/expenses', data),
  getByTrip: (tripId: string) => api.get(`/expenses/trip/${tripId}`),
  getById: (expenseId: string) => api.get(`/expenses/${expenseId}`),
  update: (expenseId: string, data: any) => api.put(`/expenses/${expenseId}`, data),
  delete: (expenseId: string) => api.delete(`/expenses/${expenseId}`),
  getAutocomplete: (tripId: string, query: string) =>
    api.get(`/expenses/autocomplete/${tripId}?q=${query}`),
};

// Settlement APIs
export const settlementAPI = {
  getByTrip: (tripId: string) => api.get(`/settlements/${tripId}`),
};

// Family Group APIs
export const familyGroupAPI = {
  create: (data: { trip_id: string; name: string; member_ids: string[] }) =>
    api.post('/family-groups', data),
  getByTrip: (tripId: string) => api.get(`/family-groups/trip/${tripId}`),
  update: (groupId: string, data: any) => api.put(`/family-groups/${groupId}`, data),
  delete: (groupId: string) => api.delete(`/family-groups/${groupId}`),
};

// Analytics APIs
export const analyticsAPI = {
  getByTrip: (tripId: string) => api.get(`/analytics/${tripId}`),
};

// Export APIs
export const exportAPI = {
  getSummary: (tripId: string) => api.get(`/export/${tripId}/summary`),
  getWhatsAppMessage: (tripId: string) => api.get(`/export/${tripId}/whatsapp`),
};

export default api;
