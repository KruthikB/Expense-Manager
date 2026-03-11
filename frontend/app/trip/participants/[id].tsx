import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  TextInput,
  Alert,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { tripAPI } from '../../../src/services/api';
import { Trip, Participant } from '../../../src/types';
import LoadingScreen from '../../../src/components/LoadingScreen';
import { useAuth } from '../../../src/context/AuthContext';
import { v4 as uuidv4 } from 'uuid';

export default function ParticipantsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [newParticipantName, setNewParticipantName] = useState('');
  const router = useRouter();
  const { user } = useAuth();

  const fetchTrip = async () => {
    try {
      const response = await tripAPI.getById(id!);
      setTrip(response.data);
    } catch (error) {
      console.error('Error fetching trip:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchTrip();
    }, [id])
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchTrip();
  };

  const copyJoinCode = async () => {
    if (trip?.join_code) {
      await Clipboard.setStringAsync(trip.join_code);
      Alert.alert('Copied!', `Join code ${trip.join_code} copied to clipboard`);
    }
  };

  const handleAddParticipant = async () => {
    if (!newParticipantName.trim()) {
      Alert.alert('Error', 'Please enter a name');
      return;
    }

    setIsAdding(true);
    try {
      // Generate a unique ID for the non-app participant
      const participantId = `manual_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      await tripAPI.addParticipant(id!, participantId, newParticipantName.trim());
      setShowAddModal(false);
      setNewParticipantName('');
      fetchTrip();
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to add participant';
      Alert.alert('Error', message);
    } finally {
      setIsAdding(false);
    }
  };

  if (isLoading || !trip) {
    return <LoadingScreen message="Loading participants..." />;
  }

  const isOwner = trip.owner_id === user?.id;

  const renderParticipant = ({ item }: { item: Participant }) => {
    const isCurrentUser = item.id === user?.id;
    const isManualParticipant = item.id.startsWith('manual_');
    const isTripOwner = item.id === trip.owner_id;

    return (
      <View style={styles.participantCard}>
        <View style={styles.avatarContainer}>
          <Text style={styles.avatarText}>
            {item.name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.participantInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.participantName}>{item.name}</Text>
            {isCurrentUser && (
              <View style={styles.youBadge}>
                <Text style={styles.youBadgeText}>You</Text>
              </View>
            )}
            {isTripOwner && (
              <View style={styles.ownerBadge}>
                <Ionicons name="star" size={12} color="#F59E0B" />
              </View>
            )}
          </View>
          <Text style={styles.participantType}>
            {isManualParticipant ? 'Added manually' : 'App user'}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Participants</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Join Code Card */}
      <View style={styles.joinCodeCard}>
        <View style={styles.joinCodeHeader}>
          <Ionicons name="qr-code" size={24} color="#2563EB" />
          <Text style={styles.joinCodeTitle}>Invite Others</Text>
        </View>
        <Text style={styles.joinCodeDescription}>
          Share this code for others to join the trip
        </Text>
        <View style={styles.codeContainer}>
          <Text style={styles.codeText}>{trip.join_code}</Text>
          <TouchableOpacity style={styles.copyButton} onPress={copyJoinCode}>
            <Ionicons name="copy-outline" size={20} color="#FFFFFF" />
            <Text style={styles.copyButtonText}>Copy</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Participants Count */}
      <View style={styles.countContainer}>
        <Text style={styles.countText}>
          {trip.participants.length} Participant{trip.participants.length !== 1 ? 's' : ''}
        </Text>
      </View>

      <FlatList
        data={trip.participants}
        keyExtractor={(item) => item.id}
        renderItem={renderParticipant}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      />

      {/* Add Manual Participant Button */}
      {!trip.is_locked && (
        <TouchableOpacity
          style={styles.fab}
          onPress={() => setShowAddModal(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="person-add" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      )}

      {/* Add Participant Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Participant</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalDescription}>
              Add someone who doesn't have the app. They can join later with the join code.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Name</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter participant's name"
                placeholderTextColor="#9CA3AF"
                value={newParticipantName}
                onChangeText={setNewParticipantName}
                autoCapitalize="words"
              />
            </View>

            <TouchableOpacity
              style={[styles.addButton, isAdding && styles.addButtonDisabled]}
              onPress={handleAddParticipant}
              disabled={isAdding}
            >
              {isAdding ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.addButtonText}>Add Participant</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  joinCodeCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  joinCodeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  joinCodeTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginLeft: 10,
  },
  joinCodeDescription: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 16,
  },
  codeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 4,
  },
  codeText: {
    flex: 1,
    fontSize: 24,
    fontWeight: '700',
    color: '#2563EB',
    textAlign: 'center',
    letterSpacing: 6,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
  },
  copyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginLeft: 6,
  },
  countContainer: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  countText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  participantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2563EB',
  },
  participantInfo: {
    flex: 1,
    marginLeft: 14,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  participantName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  youBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginLeft: 8,
  },
  youBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#22C55E',
  },
  ownerBadge: {
    backgroundColor: '#FEF3C7',
    padding: 4,
    borderRadius: 8,
    marginLeft: 6,
  },
  participantType: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  modalDescription: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 20,
    lineHeight: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 10,
  },
  input: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: '#111827',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  addButton: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  addButtonDisabled: {
    backgroundColor: '#93C5FD',
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
