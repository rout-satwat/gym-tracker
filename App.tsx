import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getDb } from './src/db/database';
import TodayScreen from './src/screens/TodayScreen';
import GymScreen from './src/screens/GymScreen';
import DietScreen from './src/screens/DietScreen';
import { colors } from './src/theme';

type TabKey = 'today' | 'gym' | 'diet';

function MainApp() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    getDb().then(() => setReady(true));
  }, []);

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  if (!ready) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Setting up local database...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <View style={styles.content}>
        {activeTab === 'today' && (
          <TodayScreen
            refreshKey={refreshKey}
            onNavigateTab={setActiveTab}
            onPlanReset={triggerRefresh}
          />
        )}
        {activeTab === 'gym' && (
          <GymScreen refreshKey={refreshKey} onWorkoutSaved={triggerRefresh} />
        )}
        {activeTab === 'diet' && (
          <DietScreen refreshKey={refreshKey} onDietUpdated={triggerRefresh} />
        )}
      </View>

      <View style={styles.tabBar}>
        <TabButton
          label="Today"
          icon="today-outline"
          activeIcon="today"
          active={activeTab === 'today'}
          onPress={() => {
            triggerRefresh();
            setActiveTab('today');
          }}
        />
        <TabButton
          label="Gym"
          icon="barbell-outline"
          activeIcon="barbell"
          active={activeTab === 'gym'}
          onPress={() => setActiveTab('gym')}
        />
        <TabButton
          label="Diet"
          icon="nutrition-outline"
          activeIcon="nutrition"
          active={activeTab === 'diet'}
          onPress={() => setActiveTab('diet')}
        />
      </View>
    </SafeAreaView>
  );
}

function TabButton({
  label,
  icon,
  activeIcon,
  active,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.tabBtn} onPress={onPress}>
      <Ionicons
        name={active ? activeIcon : icon}
        size={22}
        color={active ? colors.primary : colors.textDim}
      />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: { color: colors.textMuted, fontSize: 14 },
  content: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 8,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: { fontSize: 11, fontWeight: '600', color: colors.textDim },
  tabLabelActive: { color: colors.primary },
});
