import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PieChart, LineChart, BarChart } from 'react-native-gifted-charts';
import { tripAPI, analyticsAPI } from '../../../src/services/api';
import { Trip, Analytics, CATEGORY_COLORS } from '../../../src/types';
import LoadingScreen from '../../../src/components/LoadingScreen';

const screenWidth = Dimensions.get('window').width;

export default function AnalyticsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const router = useRouter();

  const fetchData = async () => {
    try {
      const [tripRes, analyticsRes] = await Promise.all([
        tripAPI.getById(id!),
        analyticsAPI.getByTrip(id!),
      ]);
      setTrip(tripRes.data);
      setAnalytics(analyticsRes.data);
    } catch (error) {
      console.error('Error fetching analytics:', error);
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

  if (isLoading || !trip || !analytics) {
    return <LoadingScreen message="Loading analytics..." />;
  }

  // Prepare pie chart data
  const pieData = analytics.category_breakdown.map((item) => ({
    value: item.amount,
    color: CATEGORY_COLORS[item.category] || '#7C8798',
    text: item.category,
    textColor: '#374151',
  }));

  // Prepare line chart data
  const lineData = analytics.daily_spending.map((item) => ({
    value: item.amount,
    label: item.date.slice(5),
    dataPointText: trip.currency + item.amount.toString(),
  }));

  // Prepare bar chart data
  const barData = analytics.individual_spending.map((item, index) => ({
    value: item.amount,
    label: item.name.split(' ')[0],
    frontColor: ['#2563EB', '#22C55E', '#F59E0B', '#EF4444', '#8B5CF6'][index % 5],
  }));

  const budgetPercentage = analytics.budget_percentage;
  const getBudgetColor = () => {
    if (budgetPercentage < 75) return '#22C55E';
    if (budgetPercentage < 90) return '#EAB308';
    return '#EF4444';
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Analytics</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >
        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total Spent</Text>
              <Text style={styles.summaryValue}>
                {trip.currency}{analytics.total_spent.toLocaleString()}
              </Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Budget</Text>
              <Text style={styles.summaryValue}>
                {trip.currency}{analytics.budget.toLocaleString()}
              </Text>
            </View>
          </View>
          <View style={styles.budgetProgress}>
            <View style={styles.budgetProgressBar}>
              <View
                style={[
                  styles.budgetProgressFill,
                  {
                    width: `${Math.min(budgetPercentage, 100)}%`,
                    backgroundColor: getBudgetColor(),
                  },
                ]}
              />
            </View>
            <Text style={[styles.budgetPercentage, { color: getBudgetColor() }]}>
              {budgetPercentage.toFixed(1)}% used
            </Text>
          </View>
        </View>

        {/* Category Breakdown */}
        {pieData.length > 0 && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Spending by Category</Text>
            <View style={styles.pieContainer}>
              <PieChart
                data={pieData}
                donut
                radius={80}
                innerRadius={50}
                centerLabelComponent={() => (
                  <View style={styles.pieCenter}>
                    <Text style={styles.pieCenterAmount}>
                      {trip.currency}{analytics.total_spent.toLocaleString()}
                    </Text>
                    <Text style={styles.pieCenterLabel}>Total</Text>
                  </View>
                )}
              />
            </View>
            <View style={styles.legendContainer}>
              {analytics.category_breakdown.map((item, index) => (
                <View key={index} style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: CATEGORY_COLORS[item.category] || '#7C8798' },
                    ]}
                  />
                  <Text style={styles.legendText}>{item.category}</Text>
                  <Text style={styles.legendAmount}>
                    {trip.currency}{item.amount.toLocaleString()}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Daily Spending */}
        {lineData.length > 1 && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Daily Spending Trend</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <LineChart
                data={lineData}
                width={Math.max(screenWidth - 80, lineData.length * 60)}
                height={180}
                color="#2563EB"
                thickness={2}
                startFillColor="#2563EB"
                startOpacity={0.2}
                endOpacity={0.05}
                areaChart
                curved
                hideDataPoints={false}
                dataPointsColor="#2563EB"
                yAxisTextStyle={{ color: '#6B7280', fontSize: 10 }}
                xAxisLabelTextStyle={{ color: '#6B7280', fontSize: 10 }}
                yAxisColor="#E5E7EB"
                xAxisColor="#E5E7EB"
                rulesColor="#F3F4F6"
              />
            </ScrollView>
          </View>
        )}

        {/* Individual Spending */}
        {barData.length > 0 && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Individual Contributions</Text>
            <View style={styles.barContainer}>
              <BarChart
                data={barData}
                width={screenWidth - 80}
                height={180}
                barWidth={40}
                spacing={20}
                roundedTop
                yAxisTextStyle={{ color: '#6B7280', fontSize: 10 }}
                xAxisLabelTextStyle={{ color: '#6B7280', fontSize: 10 }}
                yAxisColor="#E5E7EB"
                xAxisColor="#E5E7EB"
                rulesColor="#F3F4F6"
                noOfSections={4}
              />
            </View>
            <View style={styles.barLegend}>
              {analytics.individual_spending.map((item, index) => (
                <View key={index} style={styles.barLegendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      {
                        backgroundColor: ['#2563EB', '#22C55E', '#F59E0B', '#EF4444', '#8B5CF6'][
                          index % 5
                        ],
                      },
                    ]}
                  />
                  <Text style={styles.barLegendName}>{item.name}</Text>
                  <Text style={styles.barLegendAmount}>
                    {trip.currency}{item.amount.toLocaleString()}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {analytics.category_breakdown.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="analytics-outline" size={48} color="#D1D5DB" />
            <Text style={styles.emptyTitle}>No Data Yet</Text>
            <Text style={styles.emptyText}>Add expenses to see analytics</Text>
          </View>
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
  summaryCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
  },
  summaryDivider: {
    width: 1,
    height: 40,
    backgroundColor: '#E5E7EB',
  },
  budgetProgress: {
    marginTop: 8,
  },
  budgetProgressBar: {
    height: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 5,
    overflow: 'hidden',
  },
  budgetProgressFill: {
    height: '100%',
    borderRadius: 5,
  },
  budgetPercentage: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'right',
  },
  chartCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 20,
  },
  pieContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  pieCenter: {
    alignItems: 'center',
  },
  pieCenterAmount: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  pieCenterLabel: {
    fontSize: 11,
    color: '#6B7280',
  },
  legendContainer: {
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  legendText: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
  },
  legendAmount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  barContainer: {
    alignItems: 'center',
  },
  barLegend: {
    marginTop: 16,
    gap: 8,
  },
  barLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  barLegendName: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
    marginLeft: 10,
  },
  barLegendAmount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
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
  },
});
