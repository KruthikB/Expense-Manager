import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Share,
  RefreshControl,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { tripAPI, expenseAPI, exportAPI } from '../../src/services/api';
import { Trip, Expense } from '../../src/types';
import ExpenseItem from '../../src/components/ExpenseItem';
import LoadingScreen from '../../src/components/LoadingScreen';
import { generatePDF, generateExcel } from '../../src/utils/export';

export default function TripDashboard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const router = useRouter();

  const fetchData = async () => {
    try {
      const [tripRes, expensesRes] = await Promise.all([
        tripAPI.getById(id!),
        expenseAPI.getByTrip(id!),
      ]);
      setTrip(tripRes.data);
      setExpenses(expensesRes.data);
    } catch (error) {
      console.error('Error fetching trip:', error);
      Alert.alert('Error', 'Failed to load trip data');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [id])
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchData();
  };

  const handleToggleLock = async () => {
    try {
      await tripAPI.update(id!, { is_locked: !trip?.is_locked });
      setTrip((prev) => (prev ? { ...prev, is_locked: !prev.is_locked } : null));
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update trip');
    }
  };

  const copyJoinCode = async () => {
    if (trip?.join_code) {
      await Clipboard.setStringAsync(trip.join_code);
      Alert.alert('Copied!', `Join code ${trip.join_code} copied to clipboard`);
    }
  };

  const handleShareWhatsApp = async () => {
    try {
      const response = await exportAPI.getWhatsAppMessage(id!);
      const message = response.data.message;
      const whatsappUrl = `whatsapp://send?text=${encodeURIComponent(message)}`;
      
      const canOpen = await Linking.canOpenURL(whatsappUrl);
      if (canOpen) {
        await Linking.openURL(whatsappUrl);
      } else {
        await Share.share({ message });
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to generate summary');
    }
  };

  const handleExportPDF = async () => {
    setIsExporting(true);
    try {
      const response = await exportAPI.getSummary(id!);
      await generatePDF(response.data);
    } catch (error) {
      Alert.alert('Error', 'Failed to generate PDF');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const response = await exportAPI.getSummary(id!);
      await generateExcel(response.data);
    } catch (error) {
      Alert.alert('Error', 'Failed to generate Excel');
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoading || !trip) {
    return <LoadingScreen message="Loading trip..." />;
  }

  const spentPercentage = trip.budget > 0 ? ((trip.total_spent || 0) / trip.budget) * 100 : 0;
  const getProgressColor = () => {
    if (spentPercentage < 75) return '#22C55E';
    if (spentPercentage < 90) return '#EAB308';
    return '#EF4444';
  };

  const recentExpenses = expenses.slice(0, 5);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle} numberOfLines={1}>{trip.name}</Text>
        </View>
        <TouchableOpacity style={styles.settingsButton}>
          <Ionicons name="ellipsis-vertical" size={20} color="#6B7280" />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >
        {/* Budget Card */}
        <View style={styles.budgetCard}>
          <View style={styles.budgetHeader}>
            <Text style={styles.budgetTitle}>Budget Overview</Text>
            <View style={styles.lockToggle}>
              <Text style={styles.lockLabel}>{trip.is_locked ? 'Locked' : 'Active'}</Text>
              <Switch
                value={trip.is_locked}
                onValueChange={handleToggleLock}
                trackColor={{ false: '#E5E7EB', true: '#BFDBFE' }}
                thumbColor={trip.is_locked ? '#2563EB' : '#9CA3AF'}
              />
            </View>
          </View>

          <View style={styles.budgetStats}>
            <View style={styles.budgetStatItem}>
              <Text style={styles.budgetStatValue}>
                {trip.currency}{(trip.total_spent || 0).toLocaleString()}
              </Text>
              <Text style={styles.budgetStatLabel}>Spent</Text>
            </View>
            <View style={styles.budgetDivider} />
            <View style={styles.budgetStatItem}>
              <Text style={styles.budgetStatValue}>
                {trip.currency}{trip.budget.toLocaleString()}
              </Text>
              <Text style={styles.budgetStatLabel}>Budget</Text>
            </View>
          </View>

          <View style={styles.progressContainer}>
            <View style={styles.progressBar}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(spentPercentage, 100)}%`,
                    backgroundColor: getProgressColor(),
                  },
                ]}
              />
            </View>
            <Text style={[styles.progressText, { color: getProgressColor() }]}>
              {spentPercentage.toFixed(1)}% used
            </Text>
          </View>
        </View>

        {/* Join Code Card */}
        <View style={styles.joinCodeCard}>
          <View style={styles.joinCodeContent}>
            <Text style={styles.joinCodeLabel}>Share Code</Text>
            <Text style={styles.joinCode}>{trip.join_code}</Text>
          </View>
          <TouchableOpacity style={styles.copyButton} onPress={copyJoinCode}>
            <Ionicons name="copy-outline" size={20} color="#2563EB" />
          </TouchableOpacity>
        </View>

        {/* Quick Actions */}
        <View style={styles.actionsGrid}>
          <TouchableOpacity
            style={[styles.actionCard, trip.is_locked && styles.actionDisabled]}
            onPress={() => !trip.is_locked && router.push(`/trip/add-expense/${id}`)}
            disabled={trip.is_locked}
          >
            <View style={[styles.actionIcon, { backgroundColor: '#DCFCE7' }]}>
              <Ionicons name="add-circle" size={24} color="#22C55E" />
            </View>
            <Text style={styles.actionText}>Add Expense</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => router.push(`/trip/settlements/${id}`)}
          >
            <View style={[styles.actionIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="swap-horizontal" size={24} color="#F59E0B" />
            </View>
            <Text style={styles.actionText}>Settlements</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => router.push(`/trip/analytics/${id}`)}
          >
            <View style={[styles.actionIcon, { backgroundColor: '#EDE9FE' }]}>
              <Ionicons name="bar-chart" size={24} color="#8B5CF6" />
            </View>
            <Text style={styles.actionText}>Analytics</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => router.push(`/trip/participants/${id}`)}
          >
            <View style={[styles.actionIcon, { backgroundColor: '#DBEAFE' }]}>
              <Ionicons name="people" size={24} color="#3B82F6" />
            </View>
            <Text style={styles.actionText}>Participants</Text>
          </TouchableOpacity>
        </View>

        {/* Family Groups Link */}
        <TouchableOpacity
          style={styles.familyGroupsCard}
          onPress={() => router.push(`/trip/family-groups/${id}`)}
        >
          <View style={styles.familyGroupsContent}>
            <Ionicons name="people-circle" size={24} color="#6366F1" />
            <Text style={styles.familyGroupsText}>Manage Family Groups</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
        </TouchableOpacity>

        {/* Export Options */}
        <View style={styles.exportSection}>
          <Text style={styles.sectionTitle}>Export & Share</Text>
          <View style={styles.exportButtons}>
            <TouchableOpacity
              style={styles.exportButton}
              onPress={handleExportPDF}
              disabled={isExporting}
            >
              <Ionicons name="document-text" size={20} color="#EF4444" />
              <Text style={styles.exportButtonText}>PDF</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.exportButton}
              onPress={handleExportExcel}
              disabled={isExporting}
            >
              <Ionicons name="grid" size={20} color="#22C55E" />
              <Text style={styles.exportButtonText}>Excel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.exportButton}
              onPress={handleShareWhatsApp}
            >
              <Ionicons name="logo-whatsapp" size={20} color="#25D366" />
              <Text style={styles.exportButtonText}>WhatsApp</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Expenses */}
        <View style={styles.expensesSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Expenses</Text>
            <TouchableOpacity onPress={() => router.push(`/trip/expenses/${id}`)}>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>

          {recentExpenses.length > 0 ? (
            recentExpenses.map((expense) => (
              <ExpenseItem
                key={expense.id}
                expense={expense}
                currency={trip.currency}
                onPress={() => router.push(`/trip/edit-expense/${expense.id}`)}
              />
            ))
          ) : (
            <View style={styles.emptyExpenses}>
              <Ionicons name="receipt-outline" size={40} color="#D1D5DB" />
              <Text style={styles.emptyText}>No expenses yet</Text>
            </View>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {isExporting && (
        <View style={styles.exportingOverlay}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.exportingText}>Generating export...</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    marginHorizontal: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  settingsButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  budgetCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  budgetTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  lockToggle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lockLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginRight: 8,
  },
  budgetStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  budgetStatItem: {
    flex: 1,
    alignItems: 'center',
  },
  budgetStatValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  budgetStatLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  budgetDivider: {
    width: 1,
    height: 40,
    backgroundColor: '#E5E7EB',
  },
  progressContainer: {
    marginTop: 8,
  },
  progressBar: {
    height: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 5,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'right',
  },
  joinCodeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  joinCodeContent: {
    flex: 1,
  },
  joinCodeLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 4,
  },
  joinCode: {
    fontSize: 20,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 4,
  },
  copyButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  actionCard: {
    width: '50%',
    padding: 4,
  },
  actionDisabled: {
    opacity: 0.5,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
  },
  familyGroupsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  familyGroupsContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  familyGroupsText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#374151',
    marginLeft: 12,
  },
  exportSection: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  exportButtons: {
    flexDirection: 'row',
  },
  exportButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    marginHorizontal: 4,
  },
  exportButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
    marginLeft: 6,
  },
  expensesSection: {
    paddingHorizontal: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#2563EB',
  },
  emptyExpenses: {
    alignItems: 'center',
    paddingVertical: 32,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  emptyText: {
    fontSize: 14,
    color: '#9CA3AF',
    marginTop: 8,
  },
  exportingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  exportingText: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 12,
  },
});
