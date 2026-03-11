import React, { useState, useEffect, useCallback } from 'react';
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
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { tripAPI, expenseAPI } from '../../../src/services/api';
import { Trip, CATEGORIES } from '../../../src/types';
import LoadingScreen from '../../../src/components/LoadingScreen';

export default function AddExpenseScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const router = useRouter();

  const [formData, setFormData] = useState({
    amount: '',
    description: '',
    category: 'Food',
    date: new Date(),
    payer_id: '',
    split_among: [] as string[],
  });

  useFocusEffect(
    useCallback(() => {
      fetchTrip();
    }, [tripId])
  );

  const fetchTrip = async () => {
    try {
      const response = await tripAPI.getById(tripId!);
      setTrip(response.data);
      // Set default payer as current user (first participant for now)
      if (response.data.participants.length > 0) {
        setFormData((prev) => ({
          ...prev,
          payer_id: response.data.participants[0].id,
          split_among: response.data.participants.map((p: any) => p.id),
        }));
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to load trip');
      router.back();
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSuggestions = async (query: string) => {
    if (query.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    try {
      const response = await expenseAPI.getAutocomplete(tripId!, query);
      setSuggestions(response.data);
      setShowSuggestions(response.data.length > 0);
    } catch (error) {
      console.error('Error fetching suggestions:', error);
    }
  };

  const handleDescriptionChange = (text: string) => {
    setFormData((prev) => ({ ...prev, description: text }));
    fetchSuggestions(text);
  };

  const selectSuggestion = (suggestion: string) => {
    setFormData((prev) => ({ ...prev, description: suggestion }));
    setShowSuggestions(false);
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

  const selectAllParticipants = () => {
    if (trip) {
      setFormData((prev) => ({
        ...prev,
        split_among: trip.participants.map((p) => p.id),
      }));
    }
  };

  const deselectAllParticipants = () => {
    setFormData((prev) => ({ ...prev, split_among: [] }));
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

    if (!formData.payer_id) {
      Alert.alert('Error', 'Please select who paid');
      return;
    }

    if (formData.split_among.length === 0) {
      Alert.alert('Error', 'Please select at least one participant to split');
      return;
    }

    setIsSaving(true);
    try {
      await expenseAPI.create({
        trip_id: tripId!,
        amount: parseFloat(formData.amount),
        description: formData.description.trim(),
        category: formData.category,
        date: formData.date.toISOString().split('T')[0],
        payer_id: formData.payer_id,
        split_among: formData.split_among,
      });
      router.back();
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to save expense';
      Alert.alert('Error', message);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading || !trip) {
    return <LoadingScreen message="Loading..." />;
  }

  const sharePerPerson = formData.split_among.length > 0 && formData.amount
    ? parseFloat(formData.amount) / formData.split_among.length
    : 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="close" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add Expense</Text>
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
      </View>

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
            />
          </View>

          {/* Description with Autocomplete */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Description</Text>
            <View style={styles.autocompleteContainer}>
              <TextInput
                style={styles.input}
                placeholder="What was this expense for?"
                placeholderTextColor="#9CA3AF"
                value={formData.description}
                onChangeText={handleDescriptionChange}
                onFocus={() => setShowSuggestions(suggestions.length > 0)}
              />
              {showSuggestions && suggestions.length > 0 && (
                <View style={styles.suggestionsContainer}>
                  {suggestions.map((suggestion, index) => (
                    <TouchableOpacity
                      key={index}
                      style={styles.suggestionItem}
                      onPress={() => selectSuggestion(suggestion)}
                    >
                      <Ionicons name="time-outline" size={16} color="#6B7280" />
                      <Text style={styles.suggestionText}>{suggestion}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </View>

          {/* Date */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Date</Text>
            <TouchableOpacity
              style={styles.dateButton}
              onPress={() => setShowDatePicker(true)}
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
                  onPress={() => setFormData((prev) => ({ ...prev, category: cat.value }))}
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
                  onPress={() => setFormData((prev) => ({ ...prev, payer_id: participant.id }))}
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
            <View style={styles.splitHeader}>
              <Text style={styles.inputLabel}>Split Among</Text>
              <View style={styles.splitActions}>
                <TouchableOpacity onPress={selectAllParticipants}>
                  <Text style={styles.splitActionText}>All</Text>
                </TouchableOpacity>
                <Text style={styles.splitActionDivider}>|</Text>
                <TouchableOpacity onPress={deselectAllParticipants}>
                  <Text style={styles.splitActionText}>None</Text>
                </TouchableOpacity>
              </View>
            </View>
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
                    onPress={() => toggleParticipant(participant.id)}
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
            {formData.split_among.length > 0 && formData.amount && (
              <Text style={styles.splitSummary}>
                {trip.currency}{sharePerPerson.toFixed(2)} per person ({formData.split_among.length} people)
              </Text>
            )}
          </View>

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
  autocompleteContainer: {
    position: 'relative',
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
  suggestionsContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    maxHeight: 150,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  suggestionText: {
    fontSize: 14,
    color: '#374151',
    marginLeft: 8,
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
  splitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  splitActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  splitActionText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#2563EB',
  },
  splitActionDivider: {
    marginHorizontal: 8,
    color: '#D1D5DB',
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
  splitSummary: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 12,
  },
});
