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
  createWorkoutTemplate,
  deleteWorkoutSession,
  deleteWorkoutTemplate,
  getRecentWorkoutSessions,
  getTodayDateStr,
  getWorkoutTemplates,
  saveWorkoutSession,
} from '../db/database';
import { colors, radius, spacing } from '../theme';
import { WorkoutSession, WorkoutSet, WorkoutTemplate } from '../types';
import { confirmAction, notify } from '../utils/dialog';

interface ActiveExerciseGroup {
  exercise_name: string;
  sets: { weight: string; reps: string; completed: boolean }[];
}

interface GymScreenProps {
  onWorkoutSaved?: () => void;
}

export default function GymScreen({ onWorkoutSaved }: GymScreenProps) {
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [recentSessions, setRecentSessions] = useState<WorkoutSession[]>([]);

  // Active workout state
  const [activeWorkout, setActiveWorkout] = useState<{
    templateId: number | null;
    name: string;
    startedAt: string;
    groups: ActiveExerciseGroup[];
  } | null>(null);
  const [newExerciseName, setNewExerciseName] = useState('');

  // New template modal state
  const [showNewTemplate, setShowNewTemplate] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplNotes, setTplNotes] = useState('');
  const [tplExercises, setTplExercises] = useState<
    { name: string; sets: string; reps: string }[]
  >([{ name: '', sets: '3', reps: '10' }]);

  const loadData = useCallback(async () => {
    const [tpls, recent] = await Promise.all([
      getWorkoutTemplates(),
      getRecentWorkoutSessions(8),
    ]);
    setTemplates(tpls);
    setRecentSessions(recent);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getWorkoutTemplates(), getRecentWorkoutSessions(8)]).then(
      ([tpls, recent]) => {
        if (cancelled) return;
        setTemplates(tpls);
        setRecentSessions(recent);
      }
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const startTemplate = (tpl: WorkoutTemplate) => {
    const groups: ActiveExerciseGroup[] = tpl.exercises.map((ex) => ({
      exercise_name: ex.name,
      sets: Array.from({ length: ex.default_sets }, () => ({
        weight: '',
        reps: String(ex.default_reps),
        completed: false,
      })),
    }));
    setActiveWorkout({
      templateId: tpl.id,
      name: tpl.name,
      startedAt: new Date().toISOString(),
      groups,
    });
  };

  const startEmptyWorkout = () => {
    setActiveWorkout({
      templateId: null,
      name: 'Quick Workout',
      startedAt: new Date().toISOString(),
      groups: [],
    });
  };

  const updateSetField = (
    groupIdx: number,
    setIdx: number,
    field: 'weight' | 'reps',
    value: string
  ) => {
    if (!activeWorkout) return;
    const next = [...activeWorkout.groups];
    const sets = [...next[groupIdx].sets];
    sets[setIdx] = { ...sets[setIdx], [field]: value };
    next[groupIdx] = { ...next[groupIdx], sets };
    setActiveWorkout({ ...activeWorkout, groups: next });
  };

  const toggleSetCompleted = (groupIdx: number, setIdx: number) => {
    if (!activeWorkout) return;
    const next = [...activeWorkout.groups];
    const sets = [...next[groupIdx].sets];
    sets[setIdx] = { ...sets[setIdx], completed: !sets[setIdx].completed };
    next[groupIdx] = { ...next[groupIdx], sets };
    setActiveWorkout({ ...activeWorkout, groups: next });
  };

  const addSetToGroup = (groupIdx: number) => {
    if (!activeWorkout) return;
    const next = [...activeWorkout.groups];
    const lastSet = next[groupIdx].sets[next[groupIdx].sets.length - 1];
    next[groupIdx] = {
      ...next[groupIdx],
      sets: [
        ...next[groupIdx].sets,
        {
          weight: lastSet?.weight ?? '',
          reps: lastSet?.reps ?? '10',
          completed: false,
        },
      ],
    };
    setActiveWorkout({ ...activeWorkout, groups: next });
  };

  const removeSetFromGroup = (groupIdx: number, setIdx: number) => {
    if (!activeWorkout) return;
    const next = [...activeWorkout.groups];
    next[groupIdx] = {
      ...next[groupIdx],
      sets: next[groupIdx].sets.filter((_, i) => i !== setIdx),
    };
    setActiveWorkout({ ...activeWorkout, groups: next });
  };

  const addAdHocExercise = () => {
    if (!activeWorkout || !newExerciseName.trim()) return;
    setActiveWorkout({
      ...activeWorkout,
      groups: [
        ...activeWorkout.groups,
        {
          exercise_name: newExerciseName.trim(),
          sets: [{ weight: '', reps: '10', completed: false }],
        },
      ],
    });
    setNewExerciseName('');
  };

  const finishWorkout = async () => {
    if (!activeWorkout) return;
    const flatSets: WorkoutSet[] = [];
    for (const g of activeWorkout.groups) {
      g.sets.forEach((s, idx) => {
        if (s.completed) {
          flatSets.push({
            exercise_name: g.exercise_name,
            set_number: idx + 1,
            weight_kg: parseFloat(s.weight) || 0,
            reps: parseInt(s.reps, 10) || 0,
            completed: true,
          });
        }
      });
    }

    if (flatSets.length === 0) {
      notify(
        'No completed sets',
        'Check off at least one set before finishing, or cancel the workout.'
      );
      return;
    }

    await saveWorkoutSession(
      activeWorkout.templateId,
      activeWorkout.name,
      getTodayDateStr(),
      activeWorkout.startedAt,
      flatSets
    );
    setActiveWorkout(null);
    await loadData();
    onWorkoutSaved?.();
  };

  const handleSaveTemplate = async () => {
    if (!tplName.trim()) {
      notify('Missing name', 'Give your workout template a name.');
      return;
    }
    const validExercises = tplExercises
      .filter((e) => e.name.trim())
      .map((e) => ({
        name: e.name.trim(),
        default_sets: parseInt(e.sets, 10) || 3,
        default_reps: parseInt(e.reps, 10) || 10,
      }));

    if (validExercises.length === 0) {
      notify('Add an exercise', 'Add at least one exercise to the template.');
      return;
    }

    await createWorkoutTemplate(tplName, tplNotes, validExercises);
    setShowNewTemplate(false);
    setTplName('');
    setTplNotes('');
    setTplExercises([{ name: '', sets: '3', reps: '10' }]);
    await loadData();
  };

  const handleDeleteTemplate = (tpl: WorkoutTemplate) => {
    confirmAction('Delete Template', `Delete "${tpl.name}"?`, 'Delete', async () => {
      await deleteWorkoutTemplate(tpl.id);
      await loadData();
    });
  };

  const handleDeleteSession = (session: WorkoutSession) => {
    confirmAction(
      'Delete Workout Log',
      `Remove "${session.name}" from ${session.date_str}?`,
      'Delete',
      async () => {
        await deleteWorkoutSession(session.id);
        await loadData();
        onWorkoutSaved?.();
      }
    );
  };

  // --- ACTIVE WORKOUT VIEW ---
  if (activeWorkout) {
    const completedCount = activeWorkout.groups.reduce(
      (acc, g) => acc + g.sets.filter((s) => s.completed).length,
      0
    );

    return (
      <View style={styles.container}>
        <View style={styles.activeHeader}>
          <View>
            <Text style={styles.activeTitle}>{activeWorkout.name}</Text>
            <Text style={styles.activeSubtitle}>{completedCount} sets completed</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={styles.cancelBtn}
              onPress={() =>
                confirmAction(
                  'Discard Workout?',
                  'Unsaved progress will be lost.',
                  'Discard',
                  () => setActiveWorkout(null),
                  'Keep Going'
                )
              }
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.finishBtn} onPress={finishWorkout}>
              <Text style={styles.finishBtnText}>Finish</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {activeWorkout.groups.map((group, gIdx) => (
            <View key={`${group.exercise_name}-${gIdx}`} style={styles.card}>
              <Text style={styles.exerciseTitle}>{group.exercise_name}</Text>

              <View style={styles.setHeaderRow}>
                <Text style={[styles.setColLabel, { width: 34 }]}>SET</Text>
                <Text style={[styles.setColLabel, { flex: 1 }]}>KG</Text>
                <Text style={[styles.setColLabel, { flex: 1 }]}>REPS</Text>
                <Text style={[styles.setColLabel, { width: 44, textAlign: 'center' }]}>DONE</Text>
              </View>

              {group.sets.map((set, sIdx) => (
                <View
                  key={sIdx}
                  style={[styles.setRow, set.completed && styles.setRowCompleted]}
                >
                  <Pressable
                    onLongPress={() => removeSetFromGroup(gIdx, sIdx)}
                    style={styles.setNumBadge}
                  >
                    <Text style={styles.setNumText}>{sIdx + 1}</Text>
                  </Pressable>

                  <TextInput
                    style={styles.setInput}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={colors.textDim}
                    value={set.weight}
                    onChangeText={(v) => updateSetField(gIdx, sIdx, 'weight', v)}
                  />

                  <TextInput
                    style={styles.setInput}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor={colors.textDim}
                    value={set.reps}
                    onChangeText={(v) => updateSetField(gIdx, sIdx, 'reps', v)}
                  />

                  <Pressable
                    style={[styles.checkBtn, set.completed && styles.checkBtnActive]}
                    onPress={() => toggleSetCompleted(gIdx, sIdx)}
                  >
                    <Ionicons
                      name="checkmark"
                      size={18}
                      color={set.completed ? '#FFFFFF' : colors.textMuted}
                    />
                  </Pressable>
                </View>
              ))}

              <Pressable style={styles.addSetBtn} onPress={() => addSetToGroup(gIdx)}>
                <Ionicons name="add" size={16} color={colors.primary} />
                <Text style={styles.addSetText}>Add Set</Text>
              </Pressable>
            </View>
          ))}

          {/* Add ad-hoc exercise */}
          <View style={styles.card}>
            <Text style={styles.sectionSmallTitle}>Add Exercise</Text>
            <View style={styles.rowGap}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="e.g. Cable Flyes"
                placeholderTextColor={colors.textDim}
                value={newExerciseName}
                onChangeText={setNewExerciseName}
              />
              <Pressable style={styles.primarySmallBtn} onPress={addAdHocExercise}>
                <Text style={styles.primarySmallBtnText}>Add</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  // --- TEMPLATES & HISTORY VIEW ---
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.screenTitle}>Gym</Text>
            <Text style={styles.screenSubtitle}>Pick a routine or start fresh</Text>
          </View>
          <Pressable style={styles.primarySmallBtn} onPress={() => setShowNewTemplate(true)}>
            <Ionicons name="add" size={18} color="#FFF" />
            <Text style={styles.primarySmallBtnText}>Template</Text>
          </Pressable>
        </View>

        <Pressable style={styles.quickStartBtn} onPress={startEmptyWorkout}>
          <Ionicons name="flash" size={18} color={colors.primary} />
          <Text style={styles.quickStartText}>Start Empty Workout</Text>
        </Pressable>

        <Text style={styles.sectionTitle}>Workout Templates</Text>
        {templates.map((tpl) => (
          <View key={tpl.id} style={styles.card}>
            <View style={styles.cardTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{tpl.name}</Text>
                {!!tpl.notes && <Text style={styles.cardMuted}>{tpl.notes}</Text>}
              </View>
              <Pressable onPress={() => handleDeleteTemplate(tpl)} hitSlop={8}>
                <Ionicons name="trash-outline" size={18} color={colors.textDim} />
              </Pressable>
            </View>

            <Text style={styles.exercisePreview} numberOfLines={2}>
              {tpl.exercises.map((e) => `${e.name} (${e.default_sets}×${e.default_reps})`).join(' · ')}
            </Text>

            <Pressable style={styles.startBtn} onPress={() => startTemplate(tpl)}>
              <Ionicons name="play" size={15} color="#FFF" />
              <Text style={styles.startBtnText}>Start Workout</Text>
            </Pressable>
          </View>
        ))}

        <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>Recent Workouts</Text>
        {recentSessions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.cardMuted}>No workouts logged yet. Start a routine above!</Text>
          </View>
        ) : (
          recentSessions.map((session) => {
            const totalVolume = session.sets.reduce(
              (sum, s) => sum + s.weight_kg * s.reps,
              0
            );
            return (
              <View key={session.id} style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.cardTitle}>{session.name}</Text>
                    <Text style={styles.cardMuted}>
                      {session.date_str} · {session.sets.length} sets · {Math.round(totalVolume)} kg vol
                    </Text>
                  </View>
                  <Pressable onPress={() => handleDeleteSession(session)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={18} color={colors.textDim} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* New Template Modal */}
      <Modal visible={showNewTemplate} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.cardTopRow}>
              <Text style={styles.modalTitle}>New Workout Template</Text>
              <Pressable onPress={() => setShowNewTemplate(false)}>
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Routine Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Upper Body A"
                placeholderTextColor={colors.textDim}
                value={tplName}
                onChangeText={setTplName}
              />

              <Text style={styles.label}>Notes (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Focus on progressive overload"
                placeholderTextColor={colors.textDim}
                value={tplNotes}
                onChangeText={setTplNotes}
              />

              <Text style={styles.label}>Exercises</Text>
              {tplExercises.map((ex, idx) => (
                <View key={idx} style={styles.tplExerciseRow}>
                  <TextInput
                    style={[styles.input, { flex: 2 }]}
                    placeholder="Exercise name"
                    placeholderTextColor={colors.textDim}
                    value={ex.name}
                    onChangeText={(v) => {
                      const next = [...tplExercises];
                      next[idx].name = v;
                      setTplExercises(next);
                    }}
                  />
                  <TextInput
                    style={[styles.input, { width: 52, textAlign: 'center' }]}
                    placeholder="Sets"
                    placeholderTextColor={colors.textDim}
                    keyboardType="number-pad"
                    value={ex.sets}
                    onChangeText={(v) => {
                      const next = [...tplExercises];
                      next[idx].sets = v;
                      setTplExercises(next);
                    }}
                  />
                  <TextInput
                    style={[styles.input, { width: 52, textAlign: 'center' }]}
                    placeholder="Reps"
                    placeholderTextColor={colors.textDim}
                    keyboardType="number-pad"
                    value={ex.reps}
                    onChangeText={(v) => {
                      const next = [...tplExercises];
                      next[idx].reps = v;
                      setTplExercises(next);
                    }}
                  />
                </View>
              ))}

              <Pressable
                style={styles.addSetBtn}
                onPress={() =>
                  setTplExercises([...tplExercises, { name: '', sets: '3', reps: '10' }])
                }
              >
                <Ionicons name="add" size={16} color={colors.primary} />
                <Text style={styles.addSetText}>Add Another Exercise</Text>
              </Pressable>
            </ScrollView>

            <Pressable style={[styles.startBtn, { marginTop: spacing.md }]} onPress={handleSaveTemplate}>
              <Text style={styles.startBtnText}>Save Template</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { padding: spacing.lg, paddingBottom: 40 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  screenTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  screenSubtitle: { fontSize: 14, color: colors.textMuted, marginTop: 2 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },
  sectionSmallTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  quickStartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
    marginBottom: spacing.lg,
  },
  quickStartText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  cardMuted: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  exercisePreview: { fontSize: 13, color: colors.textMuted, marginVertical: spacing.sm, lineHeight: 19 },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 11,
    marginTop: 4,
  },
  startBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  primarySmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  primarySmallBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },

  // Active workout
  activeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  activeTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  activeSubtitle: { fontSize: 13, color: colors.success, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 8 },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
  },
  cancelBtnText: { color: colors.textMuted, fontWeight: '600', fontSize: 14 },
  finishBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.success,
  },
  finishBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  exerciseTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  setHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  setColLabel: { fontSize: 11, fontWeight: '700', color: colors.textDim },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  setRowCompleted: { backgroundColor: colors.successSoft, paddingHorizontal: 4 },
  setNumBadge: {
    width: 30,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setNumText: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
  setInput: {
    flex: 1,
    height: 38,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    color: colors.text,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
  },
  checkBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtnActive: { backgroundColor: colors.success },
  addSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    marginTop: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
  },
  addSetText: { color: colors.primary, fontWeight: '600', fontSize: 13 },

  // Modal & Inputs
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    marginTop: spacing.md,
    marginBottom: 6,
  },
  tplExerciseRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
});
