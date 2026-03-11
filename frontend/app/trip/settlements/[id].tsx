import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { tripAPI, settlementAPI, familyGroupAPI } from '../../../src/services/api';
import { Trip, Settlement, FamilySettlement, Balance } from '../../../src/types';
import LoadingScreen from '../../../src/components/LoadingScreen';

export default function SettlementsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [familySettlements, setFamilySettlements] = useState<FamilySettlement[]>([]);
  const [balances, setBalances] = useState<{ [key: string]: Balance }>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'individual' | 'family'>('individual');
  const router = useRouter();

  const fetchData = async () => {
    try {
      const [tripRes, settlementRes] = await Promise.all([
        tripAPI.getById(id!),
        settlementAPI.getByTrip(id!),
      ]);
      setTrip(tripRes.data);
      setSettlements(settlementRes.data.individual_settlements);
      setFamilySettlements(settlementRes.data.family_settlements);
      setBalances(settlementRes.data.balances);
    } catch (error) {
      console.error('Error fetching settlements:', error);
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

  if (isLoading || !trip) {
    return <LoadingScreen message="Calculating settlements..." />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settlements</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Tab Switcher */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'individual' && styles.tabActive]}
          onPress={() => setActiveTab('individual')}
        >
          <Text style={[styles.tabText, activeTab === 'individual' && styles.tabTextActive]}>
            Individual
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'family' && styles.tabActive]}
          onPress={() => setActiveTab('family')}
        >
          <Text style={[styles.tabText, activeTab === 'family' && styles.tabTextActive]}>
            Family Groups
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >
        {activeTab === 'individual' ? (
          <>
            {/* Balance Summary */}
            <View style={styles.balanceSection}>
              <Text style={styles.sectionTitle}>Balance Summary</Text>
              {Object.entries(balances).map(([participantId, balance]) => (
                <View key={participantId} style={styles.balanceCard}>
                  <View style={styles.balanceInfo}>
                    <Text style={styles.balanceName}>{balance.name}</Text>
                    <View style={styles.balanceDetails}>
                      <Text style={styles.balanceDetail}>Paid: {trip.currency}{balance.paid.toLocaleString()}</Text>
                      <Text style={styles.balanceDetail}>Share: {trip.currency}{balance.owes.toLocaleString()}</Text>
                    </View>
                  </View>
                  <View style={[
                    styles.balanceAmount,
                    balance.balance >= 0 ? styles.balancePositive : styles.balanceNegative
                  ]}>
                    <Text style={[
                      styles.balanceAmountText,
                      balance.balance >= 0 ? styles.balancePositiveText : styles.balanceNegativeText
                    ]}>
                      {balance.balance >= 0 ? '+' : ''}{trip.currency}{balance.balance.toLocaleString()}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Settlement Transactions */}
            <View style={styles.settlementSection}>
              <Text style={styles.sectionTitle}>Settlement Transactions</Text>
              <Text style={styles.sectionSubtitle}>
                Minimized to {settlements.length} transaction{settlements.length !== 1 ? 's' : ''}
              </Text>
              
              {settlements.length > 0 ? (
                settlements.map((settlement, index) => (
                  <View key={index} style={styles.settlementCard}>
                    <View style={styles.settlementParties}>
                      <View style={styles.settlementParty}>
                        <View style={[styles.avatar, styles.avatarDebtor]}>
                          <Text style={styles.avatarText}>
                            {settlement.from_name.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.partyName}>{settlement.from_name}</Text>
                      </View>
                      
                      <View style={styles.arrowContainer}>
                        <Ionicons name="arrow-forward" size={20} color="#6B7280" />
                      </View>
                      
                      <View style={styles.settlementParty}>
                        <View style={[styles.avatar, styles.avatarCreditor]}>
                          <Text style={styles.avatarText}>
                            {settlement.to_name.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.partyName}>{settlement.to_name}</Text>
                      </View>
                    </View>
                    
                    <View style={styles.settlementAmount}>
                      <Text style={styles.settlementAmountText}>
                        {trip.currency}{settlement.amount.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.emptyState}>
                  <Ionicons name="checkmark-circle" size={48} color="#22C55E" />
                  <Text style={styles.emptyTitle}>All Settled!</Text>
                  <Text style={styles.emptyText}>No pending settlements</Text>
                </View>
              )}
            </View>
          </>
        ) : (
          <>
            {/* Family Settlements */}
            <View style={styles.settlementSection}>
              <Text style={styles.sectionTitle}>Family Group Settlements</Text>
              
              {familySettlements.length > 0 ? (
                familySettlements.map((settlement, index) => (
                  <View key={index} style={styles.familySettlementCard}>
                    <View style={styles.familySettlementHeader}>
                      <Ionicons name="people" size={20} color="#6366F1" />
                      <Text style={styles.familySettlementTitle}>
                        {settlement.from_family_name}
                      </Text>
                    </View>
                    <View style={styles.familySettlementArrow}>
                      <Text style={styles.owesText}>owes</Text>
                      <Ionicons name="arrow-down" size={16} color="#6B7280" />
                    </View>
                    <View style={styles.familySettlementHeader}>
                      <Ionicons name="people" size={20} color="#22C55E" />
                      <Text style={styles.familySettlementTitle}>
                        {settlement.to_family_name}
                      </Text>
                    </View>
                    <View style={styles.familySettlementAmountContainer}>
                      <Text style={styles.familySettlementAmount}>
                        {trip.currency}{settlement.amount.toLocaleString()}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.emptyState}>
                  <Ionicons name="people-circle-outline" size={48} color="#D1D5DB" />
                  <Text style={styles.emptyTitle}>No Family Groups</Text>
                  <Text style={styles.emptyText}>
                    Create family groups to see inter-family settlements
                  </Text>
                  <TouchableOpacity
                    style={styles.createButton}
                    onPress={() => router.push(`/trip/family-groups/${id}`)}
                  >
                    <Text style={styles.createButtonText}>Manage Family Groups</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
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
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: '#2563EB',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  balanceSection: {
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 12,
  },
  balanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  balanceInfo: {
    flex: 1,
  },
  balanceName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  balanceDetails: {
    flexDirection: 'row',
  },
  balanceDetail: {
    fontSize: 12,
    color: '#6B7280',
    marginRight: 12,
  },
  balanceAmount: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  balancePositive: {
    backgroundColor: '#DCFCE7',
  },
  balanceNegative: {
    backgroundColor: '#FEF2F2',
  },
  balanceAmountText: {
    fontSize: 14,
    fontWeight: '700',
  },
  balancePositiveText: {
    color: '#22C55E',
  },
  balanceNegativeText: {
    color: '#EF4444',
  },
  settlementSection: {
    paddingHorizontal: 16,
  },
  settlementCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  settlementParties: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  settlementParty: {
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  avatarDebtor: {
    backgroundColor: '#FEE2E2',
  },
  avatarCreditor: {
    backgroundColor: '#DCFCE7',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#374151',
  },
  partyName: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
    textAlign: 'center',
  },
  arrowContainer: {
    width: 40,
    alignItems: 'center',
  },
  settlementAmount: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  settlementAmountText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  familySettlementCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  familySettlementHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  familySettlementTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
    marginLeft: 10,
  },
  familySettlementArrow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  owesText: {
    fontSize: 12,
    color: '#6B7280',
    marginRight: 4,
  },
  familySettlementAmountContainer: {
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  familySettlementAmount: {
    fontSize: 20,
    fontWeight: '700',
    color: '#2563EB',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    marginTop: 12,
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  createButton: {
    marginTop: 16,
    backgroundColor: '#2563EB',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  createButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
