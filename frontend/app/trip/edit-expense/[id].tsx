import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { tripAPI, expenseAPI } from '../../../src/services/api';
import { Trip, Expense, CATEGORIES } from '../../../src/types';
import LoadingScreen from '../../../src/components/LoadingScreen';

export default function EditExpenseScreen() {
  const { id: expenseId } = useLocalSearchParams<{ id: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [expense, setExpense] = useState<Expense | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const router = useRouter();

  const [formData, setFormData] = useState({
    amount: '',
    description: '',
    category: 'Food',
    date: new Date(),
    payer_id: '',
    split_among: [] as string[],
  });

  useEffect(() => {
    fetchData();
  }, [expenseId]);

  const fetchData = async () => {
    try {
      const expenseRes = await expenseAPI.getById(expenseId!);
      const expenseData = expenseRes.data;
      setExpense(expenseData);

      const tripRes = await tripAPI.getById(expenseData.trip_id);
      setTrip(tripRes.data);

      setFormData({
        amount: expenseData.amount.toString(),
        description: expenseData.description,
        category: expenseData.category,
        date: new Date(expenseData.date),
        payer_id: expenseData.payer_id,
        split_among: expenseData.split_among,
      });
    } catch (error) {
      Alert.alert('Error', 'Failed to load expense');
      router.back();
    } finally {
      setIsLoading(false);
    }
  };

  const toggleParticipant = (participantId: string) => {
    setFormData((prev) => {
      const isSelected = prev.split_among.includes(participantId);
      return {
        ...prev,
        split_among: isSelected
          ? prev.split_among.filter((id) => id !== participantId)
          : [...prev.split_among, participantId],
      };
    });
  };

  const handleSave = async () => {
    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }

    if (!formData.description.trim()) {
      Alert.alert('Error', 'Please enter a description');
      return;
    }

    if (formData.split_among.length === 0) {
      Alert.alert('Error', 'Please select at least one participant');
      return;
    }

    setIsSaving(true);
    try {
      await expenseAPI.update(expenseId!, {
        amount: parseFloat(formData.amount),
        description: formData.description.trim(),
        category: formData.category,
        date: formData.date.toISOString().split('T')[0],
        payer_id: formData.payer_id,
        split_among: formData.split_among,
      });
      router.back();
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to update expense';
      Alert.alert('Error', message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Expense',
      'Are you sure you want to delete this expense?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await expenseAPI.delete(expenseId!);
              router.back();
            } catch (error: any) {
              const message = error.response?.data?.detail || 'Failed to delete expense';
              Alert.alert('Error', message);
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (isLoading || !trip || !expense) {
    return <LoadingScreen message="Loading expense..." />;
  }

  const sharePerPerson = formData.split_among.length > 0 && formData.amount
    ? parseFloat(formData.amount) / formData.split_among.length
    : 0;

  const isLocked = trip.is_locked;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="close" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Expense</Text>
        {!isLocked && (
          <TouchableOpacity
            style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
            onPress={handleSave}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveButtonText}>Save</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {isLocked && (
        <View style={styles.lockedBanner}>
          <Ionicons name="lock-closed" size={16} color="#92400E" />
          <Text style={styles.lockedText}>Trip is locked. Editing disabled.</Text>
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.content}
      >
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* Amount */}
          <View style={styles.amountSection}>
            <Text style={styles.currencySymbol}>{trip.currency}</Text>
            <TextInput
              style={styles.amountInput}
              placeholder="0"
              placeholderTextColor="#D1D5DB"
              value={formData.amount}
              onChangeText={(text) => setFormData((prev) => ({ ...prev, amount: text }))}
              keyboardType="decimal-pad"
              editable={!isLocked}
            />
          </View>

          {/* Description */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Description</Text>
            <TextInput
              style={styles.input}
              placeholder="What was this expense for?"
              placeholderTextColor="#9CA3AF"
              value={formData.description}
              onChangeText={(text) => setFormData((prev) => ({ ...prev, description: text }))}
              editable={!isLocked}
            />
          </View>

          {/* Date */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Date</Text>
            <TouchableOpacity
              style={styles.dateButton}
              onPress={() => !isLocked && setShowDatePicker(true)}
              disabled={isLocked}
            >
              <Ionicons name="calendar-outline" size={20} color="#6B7280" />
              <Text style={styles.dateText}>
                {formData.date.toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </Text>
            </TouchableOpacity>
            {showDatePicker && (
              <DateTimePicker
                value={formData.date}
                mode="date"
                display="default"
                onChange={(event, date) => {
                  setShowDatePicker(false);
                  if (date) {
                    setFormData((prev) => ({ ...prev, date }));
                  }
                }}
              />
            )}
          </View>

          {/* Category */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Category</Text>
            <View style={styles.categoryGrid}>
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat.value}
                  style={[
                    styles.categoryChip,
                    formData.category === cat.value && styles.categoryChipActive,
                  ]}
                  onPress={() => !isLocked && setFormData((prev) => ({ ...prev, category: cat.value }))}
                  disabled={isLocked}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      formData.category === cat.value && styles.categoryChipTextActive,
                    ]}
                  >
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Payer */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Paid By</Text>
            <View style={styles.participantsList}>
              {trip.participants.map((participant) => (
                <TouchableOpacity
                  key={participant.id}
                  style={[
                    styles.payerChip,
                    formData.payer_id === participant.id && styles.payerChipActive,
                  ]}
                  onPress={() => !isLocked && setFormData((prev) => ({ ...prev, payer_id: participant.id }))}
                  disabled={isLocked}
                >
                  <Ionicons
                    name={formData.payer_id === participant.id ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={formData.payer_id === participant.id ? '#2563EB' : '#9CA3AF'}
                  />
                  <Text
                    style={[
                      styles.payerChipText,
                      formData.payer_id === participant.id && styles.payerChipTextActive,
                    ]}
                  >
                    {participant.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Split Among */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Split Among</Text>
            <View style={styles.participantsList}>
              {trip.participants.map((participant) => {
                const isSelected = formData.split_among.includes(participant.id);
                return (
                  <TouchableOpacity
                    key={participant.id}
                    style={[
                      styles.splitChip,
                      isSelected && styles.splitChipActive,
                    ]}
                    onPress={() => !isLocked && toggleParticipant(participant.id)}
                    disabled={isLocked}
                  >
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={18}
                      color={isSelected ? '#2563EB' : '#9CA3AF'}
                    />
                    <Text
                      style={[
                        styles.splitChipText,
                        isSelected && styles.splitChipTextActive,
                      ]}
                    >
                      {participant.name}
                    </Text>
                    {isSelected && (
                      <Text style={styles.shareAmount}>
                        {trip.currency}{sharePerPerson.toFixed(2)}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Delete Button */}
          {!isLocked && (
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <ActivityIndicator size="small" color="#EF4444" />
              ) : (
                <>
                  <Ionicons name="trash-outline" size={20} color="#EF4444" />
                  <Text style={styles.deleteButtonText}>Delete Expense</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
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
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    textAlign: 'center',
  },
  saveButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  saveButtonDisabled: {
    backgroundColor: '#93C5FD',
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF3C7',
    paddingVertical: 10,
  },
  lockedText: {
    fontSize: 13,
    color: '#92400E',
    marginLeft: 8,
  },
  content: {
    flex: 1,
  },
  amountSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
  },
  currencySymbol: {
    fontSize: 36,
    fontWeight: '600',
    color: '#6B7280',
    marginRight: 8,
  },
  amountInput: {
    fontSize: 48,
    fontWeight: '700',
    color: '#111827',
    minWidth: 120,
    textAlign: 'center',
  },
  inputGroup: {
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 10,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: '#111827',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  dateText: {
    fontSize: 16,
    color: '#111827',
    marginLeft: 10,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  categoryChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#6B7280',
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
  },
  participantsList: {
    gap: 8,
  },
  payerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  payerChipActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  payerChipText: {
    fontSize: 15,
    color: '#374151',
    marginLeft: 10,
  },
  payerChipTextActive: {
    color: '#2563EB',
    fontWeight: '600',
  },
  splitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  splitChipActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  splitChipText: {
    fontSize: 15,
    color: '#374151',
    marginLeft: 10,
    flex: 1,
  },
  splitChipTextActive: {
    color: '#2563EB',
    fontWeight: '600',
  },
  shareAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#22C55E',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginTop: 20,
    padding: 16,
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
  },
  deleteButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#EF4444',
    marginLeft: 8,
  },
});
