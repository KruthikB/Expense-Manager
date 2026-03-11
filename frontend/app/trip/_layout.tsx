import { Stack } from 'expo-router';

export default function TripLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="[id]" />
      <Stack.Screen name="expenses/[id]" />
      <Stack.Screen name="add-expense/[tripId]" />
      <Stack.Screen name="edit-expense/[id]" />
      <Stack.Screen name="settlements/[id]" />
      <Stack.Screen name="analytics/[id]" />
      <Stack.Screen name="family-groups/[id]" />
      <Stack.Screen name="participants/[id]" />
    </Stack>
  );
}
