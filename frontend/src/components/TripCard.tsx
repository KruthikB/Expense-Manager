import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Trip } from '../types';

interface TripCardProps {
  trip: Trip;
  onPress: () => void;
}

export default function TripCard({ trip, onPress }: TripCardProps) {
  const spentPercentage = trip.budget > 0 ? ((trip.total_spent || 0) / trip.budget) * 100 : 0;
  
  const getProgressColor = () => {
    if (spentPercentage < 75) return '#22C55E';
    if (spentPercentage < 90) return '#EAB308';
    return '#EF4444';
  };

  const isActive = !trip.end_date || new Date(trip.end_date) >= new Date();

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>{trip.name}</Text>
          {trip.is_locked && (
            <Ionicons name="lock-closed" size={16} color="#6B7280" style={styles.lockIcon} />
          )}
        </View>
        <View style={[styles.badge, isActive ? styles.activeBadge : styles.pastBadge]}>
          <Text style={[styles.badgeText, isActive ? styles.activeBadgeText : styles.pastBadgeText]}>
            {isActive ? 'Active' : 'Past'}
          </Text>
        </View>
      </View>

      {trip.description ? (
        <Text style={styles.description} numberOfLines={1}>{trip.description}</Text>
      ) : null}

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Ionicons name="people" size={16} color="#6B7280" />
          <Text style={styles.statText}>{trip.participants.length} people</Text>
        </View>
        <View style={styles.stat}>
          <Ionicons name="receipt" size={16} color="#6B7280" />
          <Text style={styles.statText}>{trip.expense_count || 0} expenses</Text>
        </View>
      </View>

      <View style={styles.budgetSection}>
        <View style={styles.budgetHeader}>
          <Text style={styles.budgetLabel}>Budget</Text>
          <Text style={styles.budgetAmount}>
            {trip.currency}{(trip.total_spent || 0).toLocaleString()} / {trip.currency}{trip.budget.toLocaleString()}
          </Text>
        </View>
        <View style={styles.progressBar}>
          <View 
            style={[
              styles.progressFill, 
              { 
                width: `${Math.min(spentPercentage, 100)}%`,
                backgroundColor: getProgressColor()
              }
            ]} 
          />
        </View>
        <Text style={[styles.percentText, { color: getProgressColor() }]}>
          {spentPercentage.toFixed(0)}% used
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    flex: 1,
  },
  lockIcon: {
    marginLeft: 8,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeBadge: {
    backgroundColor: '#DCFCE7',
  },
  pastBadge: {
    backgroundColor: '#F3F4F6',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  activeBadgeText: {
    color: '#22C55E',
  },
  pastBadgeText: {
    color: '#6B7280',
  },
  description: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 20,
  },
  statText: {
    fontSize: 13,
    color: '#6B7280',
    marginLeft: 6,
  },
  budgetSection: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  budgetLabel: {
    fontSize: 13,
    color: '#6B7280',
  },
  budgetAmount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  progressBar: {
    height: 8,
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  percentText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'right',
  },
});
