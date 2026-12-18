import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  createSavedFood,
  deleteFoodLog,
  deleteSavedFood,
  getDailyNutritionSummary,
  getFoodLogsByDate,
  getSavedFoods,
  getTodayDateStr,
  getUserTargets,
  logFood,
} from '../db/database';
import { colors, radius, spacing } from '../theme';
import { DailyNutritionSummary, FoodLog, SavedFood, UserTargets } from '../types';
import { confirmAction, notify } from '../utils/dialog';

interface DietScreenProps {
  refreshKey?: number;
  onDietUpdated?: () => void;
}

export default function DietScreen({ refreshKey, onDietUpdated }: DietScreenProps) {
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
  const [savedFoods, setSavedFoods] = useState<SavedFood[]>([]);
  const [todayLogs, setTodayLogs] = useState<FoodLog[]>([]);

  // Quick-log form
  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [saveForLater, setSaveForLater] = useState(true);
  const [isMeal, setIsMeal] = useState(false);

  const loadData = useCallback(async () => {
    const [sum, t, saved, logs] = await Promise.all([
      getDailyNutritionSummary(today),
      getUserTargets(),
      getSavedFoods(),
      getFoodLogsByDate(today),
    ]);
    setSummary(sum);
    setTargets(t);
    setSavedFoods(saved);
    setTodayLogs(logs);
  }, [today]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getDailyNutritionSummary(today),
      getUserTargets(),
      getSavedFoods(),
      getFoodLogsByDate(today),
    ]).then(([sum, t, saved, logs]) => {
      if (cancelled) return;
      setSummary(sum);
      setTargets(t);
      setSavedFoods(saved);
      setTodayLogs(logs);
    });
    return () => {
      cancelled = true;
    };
  }, [today, refreshKey]);

  const handleQuickLog = async () => {
    if (!name.trim()) {
      notify('Missing food name', 'Enter what you ate.');
      return;
    }
    const cal = parseFloat(calories) || 0;
    const pro = parseFloat(protein) || 0;
    const carb = parseFloat(carbs) || 0;
    const f = parseFloat(fat) || 0;

    await logFood(today, {
      name: name.trim(),
      calories: cal,
      protein_g: pro,
      carbs_g: carb,
      fat_g: f,
    });

    if (saveForLater) {
      await createSavedFood({
        name: name.trim(),
        calories: cal,
        protein_g: pro,
        carbs_g: carb,
        fat_g: f,
        is_meal: isMeal,
      });
    }

    setName('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    await loadData();
    onDietUpdated?.();
  };

  const handleOneTapLog = async (food: SavedFood) => {
    await logFood(today, {
      name: food.name,
      calories: food.calories,
      protein_g: food.protein_g,
      carbs_g: food.carbs_g,
      fat_g: food.fat_g,
    });
    await loadData();
    onDietUpdated?.();
  };

  const handleDeleteSaved = (food: SavedFood) => {
    confirmAction(
      'Remove Saved Item',
      `Delete "${food.name}" from saved foods?`,
      'Delete',
      async () => {
        await deleteSavedFood(food.id);
        await loadData();
      }
    );
  };

  const handleDeleteLog = async (id: number) => {
    await deleteFoodLog(id);
    await loadData();
    onDietUpdated?.();
  };

  const calPct = Math.min(100, Math.round((summary.calories / Math.max(1, targets.dailyCalories)) * 100));
  const proPct = Math.min(100, Math.round((summary.protein_g / Math.max(1, targets.dailyProtein)) * 100));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.screenTitle}>Diet</Text>
      <Text style={styles.screenSubtitle}>
        2,100 kcal · 100g protein · 100% peanut-free staples
      </Text>

      {/* Daily Progress Summary */}
      <View style={styles.card}>
        <View style={styles.macroRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.macroLabel}>CALORIES</Text>
            <Text style={styles.macroValue}>
              {summary.calories} <Text style={styles.macroTarget}>/ {targets.dailyCalories} kcal</Text>
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${calPct}%`, backgroundColor: colors.success }]} />
            </View>
          </View>

          <View style={{ width: 16 }} />

          <View style={{ flex: 1 }}>
            <Text style={styles.macroLabel}>PROTEIN</Text>
            <Text style={styles.macroValue}>
              {summary.protein_g}g <Text style={styles.macroTarget}>/ {targets.dailyProtein}g</Text>
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${proPct}%`, backgroundColor: colors.amber }]} />
            </View>
          </View>
        </View>

        <Text style={styles.subMacros}>
          Carbs: {summary.carbs_g}g · Fat: {summary.fat_g}g
        </Text>
      </View>

      {/* Quick Log Form */}
      <Text style={styles.sectionTitle}>Quick Log Food</Text>
      <View style={styles.card}>
        <TextInput
          style={styles.input}
          placeholder="Food or meal name (e.g. Paneer Bhurji)"
          placeholderTextColor={colors.textDim}
          value={name}
          onChangeText={setName}
        />

        <View style={styles.inputRow}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="kcal"
            placeholderTextColor={colors.textDim}
            keyboardType="decimal-pad"
            value={calories}
            onChangeText={setCalories}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Protein (g)"
            placeholderTextColor={colors.textDim}
            keyboardType="decimal-pad"
            value={protein}
            onChangeText={setProtein}
          />
        </View>

        <View style={styles.inputRow}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Carbs (g, opt)"
            placeholderTextColor={colors.textDim}
            keyboardType="decimal-pad"
            value={carbs}
            onChangeText={setCarbs}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Fat (g, opt)"
            placeholderTextColor={colors.textDim}
            keyboardType="decimal-pad"
            value={fat}
            onChangeText={setFat}
          />
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Save to My Foods / Meals</Text>
          <Switch
            value={saveForLater}
            onValueChange={setSaveForLater}
            trackColor={{ false: colors.border, true: colors.success }}
            thumbColor="#FFF"
          />
        </View>

        {saveForLater && (
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Tag as full Meal</Text>
            <Switch
              value={isMeal}
              onValueChange={setIsMeal}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFF"
            />
          </View>
        )}

        <Pressable style={styles.logBtn} onPress={handleQuickLog}>
          <Ionicons name="add-circle" size={18} color="#FFF" />
          <Text style={styles.logBtnText}>Log to Today</Text>
        </Pressable>
      </View>

      {/* Saved Foods & Meals */}
      <Text style={styles.sectionTitle}>Saved Foods & Meals (Tap + to log)</Text>
      {savedFoods.map((food) => (
        <View key={food.id} style={styles.savedRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.nameBadgeRow}>
              <Text style={styles.itemTitle}>{food.name}</Text>
              {food.is_meal && (
                <View style={styles.mealBadge}>
                  <Text style={styles.mealBadgeText}>MEAL</Text>
                </View>
              )}
            </View>
            <Text style={styles.itemSub}>
              {Math.round(food.calories)} kcal · {Math.round(food.protein_g)}g P · {Math.round(food.carbs_g)}g C · {Math.round(food.fat_g)}g F
            </Text>
          </View>

          <Pressable
            style={styles.quickAddBtn}
            onPress={() => handleOneTapLog(food)}
          >
            <Ionicons name="add" size={20} color="#FFF" />
          </Pressable>

          <Pressable
            onPress={() => handleDeleteSaved(food)}
            hitSlop={8}
            style={{ marginLeft: 10 }}
          >
            <Ionicons name="trash-outline" size={18} color={colors.textDim} />
          </Pressable>
        </View>
      ))}

      {/* Today's Log */}
      <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>Logged Today</Text>
      {todayLogs.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.itemSub}>Nothing logged today yet.</Text>
        </View>
      ) : (
        todayLogs.map((log) => (
          <View key={log.id} style={styles.savedRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{log.name}</Text>
              <Text style={styles.itemSub}>
                {Math.round(log.calories)} kcal · {Math.round(log.protein_g)}g P
              </Text>
            </View>
            <Pressable onPress={() => handleDeleteLog(log.id)} hitSlop={8}>
              <Ionicons name="close-circle-outline" size={20} color={colors.danger} />
            </Pressable>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { padding: spacing.lg, paddingBottom: 40 },
  screenTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  screenSubtitle: { fontSize: 14, color: colors.textMuted, marginTop: 2, marginBottom: spacing.md },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
  },
  macroRow: { flexDirection: 'row', alignItems: 'center' },
  macroLabel: { fontSize: 11, fontWeight: '700', color: colors.textDim, letterSpacing: 0.6 },
  macroValue: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 4 },
  macroTarget: { fontSize: 13, fontWeight: '500', color: colors.textMuted },
  progressTrack: {
    height: 6,
    backgroundColor: colors.bg,
    borderRadius: radius.full,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: radius.full },
  subMacros: { fontSize: 12, color: colors.textMuted, marginTop: spacing.md },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
    marginBottom: spacing.sm,
  },
  inputRow: { flexDirection: 'row', gap: 8 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  switchLabel: { color: colors.textMuted, fontSize: 14 },
  logBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.success,
    borderRadius: radius.md,
    paddingVertical: 12,
    marginTop: spacing.sm,
  },
  logBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  nameBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  itemSub: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  mealBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  mealBadgeText: { fontSize: 10, fontWeight: '800', color: colors.primary },
  quickAddBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
