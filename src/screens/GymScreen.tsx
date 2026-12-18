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
  getLastSetsForExercises,
  getRecentWorkoutSessions,
  getTodayDateStr,
  getWorkoutTemplates,
  saveWorkoutSession,
} from '../db/database';
import { COOLDOWN_STRETCHES } from '../db/starterData';
import { colors, radius, spacing } from '../theme';
import { WorkoutSession, WorkoutSet, WorkoutTemplate } from '../types';
import { confirmAction, notify } from '../utils/dialog';

interface ActiveSetItem {
  weight: string;
  reps: string;
  lastHint?: string;
  completed: boolean;
}

interface ActiveExerciseGroup {
  exercise_name: string;
  cue?: string;
  sets: ActiveSetItem[];
}

interface GymScreenProps {
  refreshKey?: number;
  onWorkoutSaved?: () => void;
}

function formatClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function GymScreen({ refreshKey, onWorkoutSaved }: GymScreenProps) {
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [recentSessions, setRecentSessions] = useState<WorkoutSession[]>([]);

  // Active workout state
  const [activeWorkout, setActiveWorkout] = useState<{
    templateId: number | null;
    name: string;
    startedAt: string;
    groups: ActiveExerciseGroup[];
  } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restLeftSec, setRestLeftSec] = useState(0);
  const [checkedStretches, setCheckedStretches] = useState<Record<string, boolean>>({});
  const [newExerciseName, setNewExerciseName] = useState('');

  // New template modal state
  const [showNewTemplate, setShowNewTemplate] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplNotes, setTplNotes] = useState('');
  const [tplExercises, setTplExercises] = useState<
    { name: string; sets: string; reps: string; cue: string }[]
  >([{ name: '', sets: '3', reps: '10', cue: '' }]);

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
  }, [refreshKey]);

  // Live session timer + rest countdown
  const isWorkoutActive = activeWorkout !== null;
  useEffect(() => {
    if (!isWorkoutActive) return;
    const id = setInterval(() => {
      setElapsedSec((s) => s + 1);
      setRestLeftSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isWorkoutActive]);

  const startRest = (seconds: number) => {
    setRestLeftSec(seconds);
  };

  const startTemplate = async (tpl: WorkoutTemplate) => {
    const lastMap = await getLastSetsForExercises(tpl.exercises.map((e) => e.name));

    const groups: ActiveExerciseGroup[] = tpl.exercises.map((ex) => {
      const prevSets = lastMap[ex.name] ?? [];
      return {
        exercise_name: ex.name,
        cue: ex.cue,
        sets: Array.from({ length: ex.default_sets }, (_, idx) => {
          const prev = prevSets[idx] ?? prevSets[prevSets.length - 1];
          return {
            weight: prev && prev.weight_kg > 0 ? String(prev.weight_kg) : '',
            reps: prev && prev.reps > 0 ? String(prev.reps) : String(ex.default_reps),
            lastHint: prev ? `${prev.weight_kg}kg × ${prev.reps}` : undefined,
            completed: false,
          };
        }),
      };
    });

    setElapsedSec(0);
    setRestLeftSec(0);
    setCheckedStretches({});
    setActiveWorkout({
      templateId: tpl.id,
      name: tpl.name,
      startedAt: new Date().toISOString(),
      groups,
    });
  };

  const startEmptyWorkout = () => {
    setElapsedSec(0);
    setRestLeftSec(0);
    setCheckedStretches({});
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
    const nowDone = !sets[setIdx].completed;
    sets[setIdx] = { ...sets[setIdx], completed: nowDone };
    next[groupIdx] = { ...next[groupIdx], sets };
    setActiveWorkout({ ...activeWorkout, groups: next });

    // Auto-trigger a 90s rest timer when completing a strength set (unless it's a mobility session)
    if (nowDone && !activeWorkout.name.toLowerCase().includes('mobility')) {
      startRest(90);
    }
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
          lastHint: lastSet?.lastHint,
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

    // Also include completed post-workout cooldown stretches in the session record
    COOLDOWN_STRETCHES.forEach((st) => {
      if (checkedStretches[st.id]) {
        flatSets.push({
          exercise_name: `Stretch: ${st.name}`,
          set_number: 1,
          weight_kg: 0,
          reps: 1,
          completed: true,
        });
      }
    });

    if (flatSets.length === 0) {
      notify(
        'No completed sets',
        'Check off at least one set or stretch before finishing, or cancel the workout.'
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
    setRestLeftSec(0);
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
        cue: e.cue.trim(),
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
    setTplExercises([{ name: '', sets: '3', reps: '10', cue: '' }]);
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
    const isMobilitySession = activeWorkout.name.toLowerCase().includes('mobility');
    const overCap = elapsedSec >= 60 * 60;

    return (
      <View style={styles.container}>
        <View style={styles.activeHeader}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.activeTitle} numberOfLines={1}>
              {activeWorkout.name}
            </Text>
            <View style={styles.timerMetaRow}>
              <Ionicons
                name="time-outline"
                size={14}
                color={overCap ? colors.amber : colors.success}
              />
              <Text
                style={[
                  styles.activeSubtitle,
                  overCap && { color: colors.amber },
                ]}
              >
                {formatClock(elapsedSec)} (30–60m goal) · {completedCount} sets
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={styles.cancelBtn}
              onPress={() =>
                confirmAction(
                  'Discard Workout?',
                  'Unsaved progress will be lost.',
                  'Discard',
                  () => {
                    setActiveWorkout(null);
                    setRestLeftSec(0);
                  },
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

        {/* Quick Rest Timer Bar */}
        <View style={styles.restBar}>
          <View style={styles.restLabelWrap}>
            <Ionicons
              name="hourglass-outline"
              size={15}
              color={restLeftSec > 0 ? colors.amber : colors.textMuted}
            />
            <Text
              style={[
                styles.restStatusText,
                restLeftSec > 0 && { color: colors.amber, fontWeight: '800' },
              ]}
            >
              {restLeftSec > 0 ? `Rest ${formatClock(restLeftSec)}` : 'Rest Timer'}
            </Text>
          </View>
          <View style={styles.restChips}>
            {[60, 90, 120, 180].map((sec) => (
              <Pressable
                key={sec}
                style={styles.restChip}
                onPress={() => startRest(sec)}
              >
                <Text style={styles.restChipText}>
                  {sec < 120 ? `${sec}s` : `${sec / 60}m`}
                </Text>
              </Pressable>
            ))}
            {restLeftSec > 0 && (
              <Pressable
                style={[styles.restChip, { backgroundColor: colors.dangerSoft }]}
                onPress={() => setRestLeftSec(0)}
              >
                <Text style={[styles.restChipText, { color: colors.danger }]}>Skip</Text>
              </Pressable>
            )}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {activeWorkout.groups.map((group, gIdx) => {
            const sampleLast = group.sets.find((s) => s.lastHint)?.lastHint;
            return (
              <View key={`${group.exercise_name}-${gIdx}`} style={styles.card}>
                <View style={styles.exerciseTitleRow}>
                  <Text style={styles.exerciseTitle}>{group.exercise_name}</Text>
                  {sampleLast && (
                    <View style={styles.lastBadge}>
                      <Text style={styles.lastBadgeText}>Last: {sampleLast}</Text>
                    </View>
                  )}
                </View>

                {!!group.cue && <Text style={styles.cueText}>{group.cue}</Text>}

                <View style={styles.setHeaderRow}>
                  <Text style={[styles.setColLabel, { width: 34 }]}>SET</Text>
                  <Text style={[styles.setColLabel, { flex: 1 }]}>
                    {isMobilitySession ? 'KG (OPT)' : 'KG'}
                  </Text>
                  <Text style={[styles.setColLabel, { flex: 1 }]}>
                    {isMobilitySession ? 'SEC / REPS' : 'REPS'}
                  </Text>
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
            );
          })}

          {/* Built-in 5-Min Lower-Back & Hamstring Cool-Down Stretches */}
          {!isMobilitySession && (
            <View style={[styles.card, { borderColor: colors.success }]}>
              <View style={styles.stretchHeader}>
                <Ionicons name="body-outline" size={18} color={colors.success} />
                <Text style={styles.stretchCardTitle}>
                  5-Min Lower-Back & Hamstring Relax
                </Text>
              </View>
              <Text style={styles.cueText}>
                Check these off before leaving to decompress your lower back and loosen tight hamstrings.
              </Text>

              {COOLDOWN_STRETCHES.map((st) => {
                const done = !!checkedStretches[st.id];
                return (
                  <Pressable
                    key={st.id}
                    style={[styles.stretchRow, done && styles.setRowCompleted]}
                    onPress={() =>
                      setCheckedStretches((prev) => ({ ...prev, [st.id]: !prev[st.id] }))
                    }
                  >
                    <Ionicons
                      name={done ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={done ? colors.success : colors.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stretchName}>{st.name}</Text>
                      <Text style={styles.stretchDetail}>{st.detail}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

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
            <Text style={styles.screenTitle}>Gym & Mobility</Text>
            <Text style={styles.screenSubtitle}>
              4-day strength + joint care (30–60 min) & stretches
            </Text>
          </View>
          <Pressable style={styles.primarySmallBtn} onPress={() => setShowNewTemplate(true)}>
            <Ionicons name="add" size={18} color="#FFF" />
            <Text style={styles.primarySmallBtnText}>Routine</Text>
          </Pressable>
        </View>

        <Pressable style={styles.quickStartBtn} onPress={startEmptyWorkout}>
          <Ionicons name="flash" size={18} color={colors.primary} />
          <Text style={styles.quickStartText}>Start Empty Workout</Text>
        </Pressable>

        <Text style={styles.sectionTitle}>Your Recomp & Stretch Routines</Text>
        {templates.map((tpl) => {
          const isMobility = tpl.name.toLowerCase().includes('mobility');
          return (
            <View
              key={tpl.id}
              style={[
                styles.card,
                isMobility && { borderColor: colors.success },
              ]}
            >
              <View style={styles.cardTopRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.cardTitle}>{tpl.name}</Text>
                  {!!tpl.notes && <Text style={styles.cardMuted}>{tpl.notes}</Text>}
                </View>
                <Pressable onPress={() => handleDeleteTemplate(tpl)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={colors.textDim} />
                </Pressable>
              </View>

              <Text style={styles.exercisePreview} numberOfLines={3}>
                {tpl.exercises
                  .map((e) => `${e.name} (${e.default_sets}×${e.default_reps})`)
                  .join(' · ')}
              </Text>

              <Pressable
                style={[
                  styles.startBtn,
                  isMobility && { backgroundColor: colors.success },
                ]}
                onPress={() => startTemplate(tpl)}
              >
                <Ionicons name={isMobility ? 'body' : 'play'} size={15} color="#FFF" />
                <Text style={styles.startBtnText}>
                  {isMobility ? 'Start Stretch Session' : 'Start Workout'}
                </Text>
              </Pressable>
            </View>
          );
        })}

        <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>Recent Sessions</Text>
        {recentSessions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.cardMuted}>No workouts logged yet. Start Upper A or Mobility above!</Text>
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
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{session.name}</Text>
                    <Text style={styles.cardMuted}>
                      {session.date_str} · {session.sets.length} sets
                      {totalVolume > 0 ? ` · ${Math.round(totalVolume)} kg vol` : ''}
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
              <Text style={styles.modalTitle}>New Routine</Text>
              <Pressable onPress={() => setShowNewTemplate(false)}>
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Routine Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Core & Stretch Flow"
                placeholderTextColor={colors.textDim}
                value={tplName}
                onChangeText={setTplName}
              />

              <Text style={styles.label}>Notes (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 30 min · joint focus"
                placeholderTextColor={colors.textDim}
                value={tplNotes}
                onChangeText={setTplNotes}
              />

              <Text style={styles.label}>Exercises</Text>
              {tplExercises.map((ex, idx) => (
                <View key={idx} style={{ marginBottom: 10 }}>
                  <View style={styles.tplExerciseRow}>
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
                  <TextInput
                    style={styles.input}
                    placeholder="Form / joint cue (optional)"
                    placeholderTextColor={colors.textDim}
                    value={ex.cue}
                    onChangeText={(v) => {
                      const next = [...tplExercises];
                      next[idx].cue = v;
                      setTplExercises(next);
                    }}
                  />
                </View>
              ))}

              <Pressable
                style={styles.addSetBtn}
                onPress={() =>
                  setTplExercises([
                    ...tplExercises,
                    { name: '', sets: '3', reps: '10', cue: '' },
                  ])
                }
              >
                <Ionicons name="add" size={16} color={colors.primary} />
                <Text style={styles.addSetText}>Add Another Exercise</Text>
              </Pressable>
            </ScrollView>

            <Pressable style={[styles.startBtn, { marginTop: spacing.md }]} onPress={handleSaveTemplate}>
              <Text style={styles.startBtnText}>Save Routine</Text>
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
  screenSubtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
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

  // Active workout & timers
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
  activeTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  timerMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  activeSubtitle: { fontSize: 12, color: colors.success, fontWeight: '600' },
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
  restBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  restLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  restStatusText: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  restChips: { flexDirection: 'row', gap: 6 },
  restChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  restChipText: { color: colors.text, fontSize: 12, fontWeight: '700' },

  exerciseTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  exerciseTitle: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  lastBadge: {
    backgroundColor: colors.amberSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  lastBadgeText: { fontSize: 11, fontWeight: '700', color: colors.amber },
  cueText: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
    marginBottom: spacing.sm,
  },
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

  // Cool-down stretches
  stretchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  stretchCardTitle: { fontSize: 16, fontWeight: '700', color: colors.success },
  stretchRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stretchName: { fontSize: 14, fontWeight: '700', color: colors.text },
  stretchDetail: { fontSize: 12, color: colors.textMuted, marginTop: 2, lineHeight: 17 },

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
  tplExerciseRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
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
