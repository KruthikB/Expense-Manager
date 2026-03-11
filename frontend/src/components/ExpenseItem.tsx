import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Expense, CATEGORY_COLORS } from '../types';

interface ExpenseItemProps {
  expense: Expense;
  currency: string;
  onPress: () => void;
}

const getCategoryIcon = (category: string): keyof typeof Ionicons.glyphMap => {
  const icons: { [key: string]: keyof typeof Ionicons.glyphMap } = {
    Food: 'restaurant',
    Transport: 'car',
    Accommodation: 'bed',
    Shopping: 'cart',
    Entertainment: 'film',
    Activities: 'bicycle',
    Medical: 'medkit',
    Other: 'ellipsis-horizontal',
  };
  return icons[category] || 'ellipsis-horizontal';
};

export default function ExpenseItem({ expense, currency, onPress }: ExpenseItemProps) {
  const categoryColor = CATEGORY_COLORS[expense.category] || '#7C8798';
  
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.iconContainer, { backgroundColor: categoryColor + '20' }]}>
        <Ionicons name={getCategoryIcon(expense.category)} size={20} color={categoryColor} />
      </View>
      
      <View style={styles.content}>
        <Text style={styles.description} numberOfLines={1}>{expense.description}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.meta}>{formatDate(expense.date)}</Text>
          <Text style={styles.metaDot}>•</Text>
          <Text style={styles.meta}>Paid by {expense.payer_name}</Text>
        </View>
      </View>
      
      <View style={styles.amountContainer}>
        <Text style={styles.amount}>{currency}{expense.amount.toLocaleString()}</Text>
        <Text style={styles.splitInfo}>
          Split: {expense.split_among.length}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    marginLeft: 12,
  },
  description: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  meta: {
    fontSize: 12,
    color: '#6B7280',
  },
  metaDot: {
    fontSize: 12,
    color: '#D1D5DB',
    marginHorizontal: 6,
  },
  amountContainer: {
    alignItems: 'flex-end',
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  splitInfo: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
  },
});
