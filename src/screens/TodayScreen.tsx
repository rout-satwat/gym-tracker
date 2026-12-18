import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  getDailyNutritionSummary,
  getFoodLogsByDate,
  getTodayDateStr,
  getUserTargets,
  getWorkoutSessionsByDate,
  importAllData,
  exportAllData,
  resetToRecommendedPlan,
  updateUserTargets,
} from '../db/database';
import { canPickBackupFile, pickBackupFile, saveBackup } from '../utils/backupIO';
import { confirmAction, notify } from '../utils/dialog';
import { colors, radius, spacing } from '../theme';
import {
  DailyNutritionSummary,
  FoodLog,
  UserTargets,
  WorkoutSession,
} from '../types';

interface TodayScreenProps {
  refreshKey: number;
  onNavigateTab: (tab: 'today' | 'gym' | 'diet') => void;
  onPlanReset?: () => void;
}

export default function TodayScreen({
  refreshKey,
  onNavigateTab,
  onPlanReset,
}: TodayScreenProps) {
  const today = getTodayDateStr();
  const [summary, setSummary] = useState<DailyNutritionSummary>({
    calories: 0,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
  });
  const [targets, setTargets] = useState<UserTargets>({
    dailyCalories: 2100,
    dailyProtein: 100,
  });
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [foodLogs, setFoodLogs] = useState<FoodLog[]>([]);

  // Edit targets modal
  const [showTargetsModal, setShowTargetsModal] = useState(false);
  const [calInput, setCalInput] = useState('2100');
  const [proInput, setProInput] = useState('100');
  const [pasteBackup, setPasteBackup] = useState('');

  const runImport = (json: string) => {
    confirmAction(
      'Restore Backup?',
      'This replaces ALL current workouts, foods and logs with the backup.',
      'Restore',
      async () => {
        try {
          await importAllData(json);
          setPasteBackup('');
          setShowTargetsModal(false);
          await loadData();
          notify('Backup restored');
        } catch (e) {
          notify('Import failed', (e as Error).message);
        }
      }
    );
  };

  const handleExport = async () => {
    try {
      await saveBackup(await exportAllData());
    } catch (e) {
      notify('Export failed', (e as Error).message);
    }
  };

  const handleImport = async () => {
    if (canPickBackupFile) {
      const json = await pickBackupFile();
      if (json) runImport(json);
    } else if (pasteBackup.trim()) {
      runImport(pasteBackup.trim());
    } else {
      notify('Paste your backup', 'Paste the backup text into the box first.');
    }
  };

  const loadData = useCallback(async () => {
    const [sum, t, sess, logs] = await Promise.all([
      getDailyNutritionSummary(today),
      getUserTargets(),
      getWorkoutSessionsByDate(today),
      getFoodLogsByDate(today),
    ]);
    setSummary(sum);
    setTargets(t);
    setCalInput(String(t.dailyCalories));
    setProInput(String(t.dailyProtein));
    setSessions(sess);
    setFoodLogs(logs);
  }, [today]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const handleSaveTargets = async () => {
    const cal = parseInt(calInput, 10) || 2100;
    const pro = parseInt(proInput, 10) || 100;
    await updateUserTargets({ dailyCalories: cal, dailyProtein: pro });
    setShowTargetsModal(false);
    await loadData();
  };

  const handleResetPlan = () => {
    confirmAction(
      'Reload Recomp Plan?',
      'Restores the 4-day Strength + Mobility routines, peanut-free starter foods, and 2,100 kcal / 100g protein targets. Your logged history is kept.',
      'Reload Plan',
      async () => {
        await resetToRecommendedPlan();
        setShowTargetsModal(false);
        await loadData();
        onPlanReset?.();
        notify('Recomp & Mobility plan loaded');
      }
    );
  };

  const calRemaining = Math.max(0, targets.dailyCalories - summary.calories);
  const calPct = Math.min(100, Math.round((summary.calories / Math.max(1, targets.dailyCalories)) * 100));
  const proPct = Math.min(100, Math.round((summary.protein_g / Math.max(1, targets.dailyProtein)) * 100));

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <View style={styles.topRow}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.screenTitle}>Today</Text>
          <Text style={styles.screenSubtitle}>
            {today} · Recomp (30–60m Strength + Back/Hamstring Care)
          </Text>
        </View>
        <Pressable style={styles.iconBtn} onPress={() => setShowTargetsModal(true)}>
          <Ionicons name="options-outline" size={20} color={colors.text} />
        </Pressable>
      </View>

      {/* Nutrition Overview Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Nutrition</Text>
          <Pressable onPress={() => onNavigateTab('diet')}>
            <Text style={styles.linkText}>+ Log Food</Text>
          </Pressable>
        </View>

        <View style={styles.bigStatsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>{summary.calories}</Text>
            <Text style={styles.statLabel}>kcal eaten</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statBox}>
            <Text style={[styles.statNumber, { color: colors.success }]}>{calRemaining}</Text>
            <Text style={styles.statLabel}>kcal left</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statBox}>
            <Text style={[styles.statNumber, { color: colors.amber }]}>{summary.protein_g}g</Text>
            <Text style={styles.statLabel}>protein</Text>
          </View>
        </View>

        <View style={styles.barGroup}>
          <View style={styles.barLabelRow}>
            <Text style={styles.barLabel}>Calories ({calPct}%)</Text>
            <Text style={styles.barLabel}>
              {summary.calories} / {targets.dailyCalories} kcal
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${calPct}%`, backgroundColor: colors.success }]} />
          </View>
        </View>

        <View style={styles.barGroup}>
          <View style={styles.barLabelRow}>
            <Text style={styles.barLabel}>Protein ({proPct}%)</Text>
            <Text style={styles.barLabel}>
              {summary.protein_g}g / {targets.dailyProtein}g
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${proPct}%`, backgroundColor: colors.amber }]} />
          </View>
        </View>
      </View>

      {/* Today's Workouts Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Gym</Text>
          <Pressable onPress={() => onNavigateTab('gym')}>
            <Text style={styles.linkText}>Start Workout</Text>
          </Pressable>
        </View>

        {sessions.length === 0 ? (
          <Pressable style={styles.ctaBox} onPress={() => onNavigateTab('gym')}>
            <Ionicons name="barbell-outline" size={24} color={colors.primary} />
            <Text style={styles.ctaText}>No workout logged today. Tap to pick a routine.</Text>
          </Pressable>
        ) : (
          sessions.map((s) => {
            const vol = Math.round(
              s.sets.reduce((acc, st) => acc + st.weight_kg * st.reps, 0)
            );
            return (
              <View key={s.id} style={styles.listRow}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.rowTitle}>{s.name}</Text>
                  <Text style={styles.rowSub}>
                    {s.sets.length} sets · {vol} kg total volume
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Today's Meals Snapshot */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Meals Logged ({foodLogs.length})</Text>
          <Pressable onPress={() => onNavigateTab('diet')}>
            <Text style={styles.linkText}>View All</Text>
          </Pressable>
        </View>

        {foodLogs.length === 0 ? (
          <Text style={styles.rowSub}>No meals logged yet today.</Text>
        ) : (
          foodLogs.slice(0, 5).map((f) => (
            <View key={f.id} style={styles.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{f.name}</Text>
                <Text style={styles.rowSub}>
                  {Math.round(f.calories)} kcal · {Math.round(f.protein_g)}g P
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Edit Targets Modal */}
      <Modal visible={showTargetsModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Settings</Text>
            <Text style={styles.label}>Daily Calories (kcal)</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={calInput}
              onChangeText={setCalInput}
            />

            <Text style={styles.label}>Daily Protein (g)</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={proInput}
              onChangeText={setProInput}
            />

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setShowTargetsModal(false)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={handleSaveTargets}>
                <Text style={styles.saveText}>Save</Text>
              </Pressable>
            </View>

            <View style={styles.backupSection}>
              <Text style={styles.modalTitle}>Backup</Text>
              <Text style={styles.rowSub}>
                Your data lives only on this device. Export a backup regularly.
              </Text>

              {!canPickBackupFile && (
                <TextInput
                  style={[styles.input, { marginTop: spacing.sm, maxHeight: 90 }]}
                  placeholder="Paste backup text here to restore"
                  placeholderTextColor={colors.textDim}
                  multiline
                  value={pasteBackup}
                  onChangeText={setPasteBackup}
                />
              )}

              <View style={styles.backupRow}>
                <Pressable style={styles.backupBtn} onPress={handleExport}>
                  <Ionicons name="download-outline" size={16} color={colors.primary} />
                  <Text style={styles.backupBtnText}>Export</Text>
                </Pressable>
                <Pressable style={styles.backupBtn} onPress={handleImport}>
                  <Ionicons name="cloud-upload-outline" size={16} color={colors.primary} />
                  <Text style={styles.backupBtnText}>Import</Text>
                </Pressable>
              </View>

              <Pressable
                style={[styles.backupBtn, { marginTop: spacing.sm, flex: 0 }]}
                onPress={handleResetPlan}
              >
                <Ionicons name="refresh-outline" size={16} color={colors.success} />
                <Text style={[styles.backupBtnText, { color: colors.success }]}>
                  Reload 4-Day Recomp & Stretch Plan
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { padding: spacing.lg, paddingBottom: 40 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  screenTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  screenSubtitle: { fontSize: 14, color: colors.textMuted, marginTop: 2 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  linkText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  bigStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginBottom: spacing.md,
  },
  statBox: { alignItems: 'center', flex: 1 },
  statNumber: { fontSize: 22, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  divider: { width: 1, height: 32, backgroundColor: colors.border },
  barGroup: { marginTop: spacing.sm },
  barLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  barLabel: { fontSize: 12, color: colors.textMuted },
  progressTrack: {
    height: 7,
    backgroundColor: colors.bg,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: radius.full },
  ctaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  ctaText: { color: colors.text, fontSize: 14, flex: 1 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  rowSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: spacing.sm },
  label: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: spacing.lg,
  },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.sm },
  cancelText: { color: colors.textMuted, fontWeight: '600' },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
  },
  saveText: { color: '#FFF', fontWeight: '700' },
  backupSection: {
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  backupRow: { flexDirection: 'row', gap: 10, marginTop: spacing.md },
  backupBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
  },
  backupBtnText: { color: colors.primary, fontWeight: '700' },
});
