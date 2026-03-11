export interface User {
  id: string;
  phone: string;
  name: string;
  created_at: string;
}

export interface Participant {
  id: string;
  name: string;
}

export interface Trip {
  id: string;
  name: string;
  description: string;
  budget: number;
  currency: string;
  start_date?: string;
  end_date?: string;
  owner_id: string;
  join_code: string;
  is_locked: boolean;
  participants: Participant[];
  total_spent?: number;
  expense_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  trip_id: string;
  amount: number;
  description: string;
  category: string;
  date: string;
  payer_id: string;
  payer_name?: string;
  split_among: string[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FamilyGroup {
  id: string;
  trip_id: string;
  name: string;
  member_ids: string[];
  members?: { id: string; name: string }[];
  created_by: string;
  created_at: string;
}

export interface Settlement {
  from_id: string;
  from_name: string;
  to_id: string;
  to_name: string;
  amount: number;
}

export interface FamilySettlement {
  from_family_id: string;
  from_family_name: string;
  to_family_id: string;
  to_family_name: string;
  amount: number;
}

export interface Balance {
  name: string;
  paid: number;
  owes: number;
  balance: number;
}

export interface Analytics {
  category_breakdown: { category: string; amount: number }[];
  daily_spending: { date: string; amount: number }[];
  individual_spending: { name: string; amount: number }[];
  total_spent: number;
  budget: number;
  budget_percentage: number;
}

export const CATEGORIES = [
  { label: 'Food', value: 'Food', icon: 'restaurant' },
  { label: 'Transport', value: 'Transport', icon: 'car' },
  { label: 'Accommodation', value: 'Accommodation', icon: 'bed' },
  { label: 'Shopping', value: 'Shopping', icon: 'cart' },
  { label: 'Entertainment', value: 'Entertainment', icon: 'film' },
  { label: 'Activities', value: 'Activities', icon: 'bicycle' },
  { label: 'Medical', value: 'Medical', icon: 'medkit' },
  { label: 'Other', value: 'Other', icon: 'ellipsis-horizontal' },
];

export const CATEGORY_COLORS: { [key: string]: string } = {
  Food: '#FF6384',
  Transport: '#36A2EB',
  Accommodation: '#FFCE56',
  Shopping: '#4BC0C0',
  Entertainment: '#9966FF',
  Activities: '#FF9F40',
  Medical: '#C9CBCF',
  Other: '#7C8798',
};
