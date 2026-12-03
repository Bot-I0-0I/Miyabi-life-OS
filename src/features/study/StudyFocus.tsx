/**
 * @module features/study/StudyFocus
 * Comprehensive Study Hub supporting Pomodoro & Flowtime timers, topic mastery tracking,
 * SM-2 spaced repetition flashcards with bulk import & type-check, topic study notes,
 * exam countdown readiness, ambient soundscapes, and lock-screen timer controls.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  BarChart3,
  BookMarked,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  CloudRain,
  Coffee,
  FileText,
  Flame,
  Headphones,
  Keyboard,
  Layers,
  ListPlus,
  Lock,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  addDaysToDateStr,
  ambientAudio,
  computeActiveDateSet,
  computeConsistencyStreak,
  db,
  getMotivationQuote,
  lockScreenWidget,
  logError,
  playDistraction,
  playSessionComplete,
  playSessionStart,
  playSuccessChime,
  STREAK_WINDOW_DAYS,
  syncTodayWinterArcProgress,
  type AmbientPreset,
  type AnimeQuote,
  type Flashcard,
  type StudySession,
  type StudyTopic,
  type TopicColor,
} from '../../core';
import { COMPANION_INFO, useCompanion } from '../companion/CompanionContext';
import { CompanionAvatar, STUDY_HERO_SRC } from '../companion/CompanionMascot';
import {
  buildWeeklyFocusBars,
  computeNextSM2,
  formatTime,
  parseBulkFlashcards,
  type SM2Quality,
} from './studyUtils';

const PRESET_MINUTES = [15, 25, 45, 60];
const MULTIPLIER_INTERVAL_SEC = 300;
const RESET_THRESHOLD_MS = 30_000;
const GRACE_THRESHOLD_MS = 3_000;

const AMBIENT_OPTIONS: {
  key: AmbientPreset;
  label: string;
  icon: typeof VolumeX;
}[] = [
  { key: 'off', label: 'Quiet', icon: VolumeX },
  { key: 'rain', label: 'Rain', icon: CloudRain },
  { key: 'brown', label: 'Lo-Fi', icon: Headphones },
  { key: 'fireplace', label: 'Hearth', icon: Flame },
];

const TOPIC_COLORS: Record<
  TopicColor,
  { bar: string; dot: string; badge: string; label: string }
> = {
  cyan: {
    bar: 'bg-blue-700 dark:bg-sky-400',
    dot: 'bg-blue-700 dark:bg-sky-400',
    badge: 'text-blue-700 dark:text-sky-300',
    label: 'Cobalt',
  },
  pink: {
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
    badge: 'text-rose-600 dark:text-rose-300',
    label: 'Coral',
  },
  emerald: {
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    badge: 'text-emerald-700 dark:text-emerald-300',
    label: 'Mint',
  },
  amber: {
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    badge: 'text-amber-700 dark:text-amber-300',
    label: 'Gold',
  },
  violet: {
    bar: 'bg-violet-500',
    dot: 'bg-violet-500',
    badge: 'text-violet-700 dark:text-violet-300',
    label: 'Violet',
  },
};

type Phase = 'idle' | 'focusing' | 'break' | 'completed';
type StudySubTab = 'focus' | 'flashcards' | 'exams';
type TimerMode = 'pomodoro' | 'flow';

interface StudyFocusProps {
  initialTaskId?: number | '';
  onConsumedInitialTask?: () => void;
}

export function StudyFocus({
  initialTaskId,
  onConsumedInitialTask,
}: StudyFocusProps = {}) {
  const {
    settings,
    todayDate: today,
    mood,
    triggerMood,
    triggerPose,
    triggerEnergyBoost,
    updateSettings,
  } = useCompanion();
  const companionMeta = COMPANION_INFO[settings.companion] ?? COMPANION_INFO.miyabi;

  // Canonical 30-day window & 7-day window anchored to reactive todayDate
  const streakWindow = useMemo(
    () =>
      Array.from({ length: STREAK_WINDOW_DAYS }, (_, i) =>
        addDaysToDateStr(today, i - (STREAK_WINDOW_DAYS - 1))
      ),
    [today]
  );
  const last7 = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateStr(today, i - 6)),
    [today]
  );

  const [subTab, setSubTab] = useState<StudySubTab>('focus');

  const [timerMode, setTimerMode] = useState<TimerMode>('pomodoro');
  const [focusMinutes, setFocusMinutes] = useState<number>(
    settings.defaultFocusMinutes || 25
  );
  const [breakMinutes, setBreakMinutes] = useState<number>(
    settings.defaultBreakMinutes || 5
  );
  const [autoStartBreak, setAutoStartBreak] = useState(false);
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');
  const [historyFilterTopicId, setHistoryFilterTopicId] = useState<number | 'all'>(
    'all'
  );
  const [sessionNotes, setSessionNotes] = useState('');
  const [linkedTaskId, setLinkedTaskId] = useState<number | ''>(
    initialTaskId ?? ''
  );
  const [autoCompleteTask, setAutoCompleteTask] = useState(true);

  const [brainDumpInput, setBrainDumpInput] = useState('');
  const [brainDumps, setBrainDumps] = useState<{ id: string; text: string }[]>([]);

  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicTargetHours, setNewTopicTargetHours] = useState('10');
  const [newTopicColor, setNewTopicColor] = useState<TopicColor>('cyan');

  const [quote, setQuote] = useState<AnimeQuote>(() =>
    getMotivationQuote('start')
  );
  const lastMilestoneRef = useRef<number>(0);

  const [ambient, setAmbient] = useState<AmbientPreset>('off');
  const [ambientVol, setAmbientVol] = useState(0.45);

  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [focusStreak, setFocusStreak] = useState(0);
  const [points, setPoints] = useState(0);
  const [distractions, setDistractions] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [lastSession, setLastSession] = useState<StudySession | null>(null);

  const [fcTopicId, setFcTopicId] = useState<number | 'all'>('all');
  const [fcDueOnly, setFcDueOnly] = useState(true);
  const [fcTypeMode, setFcTypeMode] = useState(false);
  const [fcTypedAnswer, setFcTypedAnswer] = useState('');
  const [fcFront, setFcFront] = useState('');
  const [fcBack, setFcBack] = useState('');
  const [fcBulkOpen, setFcBulkOpen] = useState(false);
  const [fcBulkText, setFcBulkText] = useState('');
  const [fcIndex, setFcIndex] = useState(0);
  const [fcFlipped, setFcFlipped] = useState(false);

  const [noteTopicId, setNoteTopicId] = useState<number | ''>('');
  const [noteContent, setNoteContent] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState(() => addDaysToDateStr(today, 14));
  const [examTopicId, setExamTopicId] = useState<number | ''>('');
  const [examTargetHours, setExamTargetHours] = useState('20');

  const hiddenSinceRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const multiplierRef = useRef(1);
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsed;

  const plannedSeconds = Math.max(60, Math.round(focusMinutes * 60));
  const breakSeconds = Math.max(60, Math.round(breakMinutes * 60));

  const multiplier = Math.min(
    5,
    Math.floor(focusStreak / MULTIPLIER_INTERVAL_SEC) + 1
  );
  multiplierRef.current = multiplier;

  useEffect(() => {
    if (phase === 'idle') {
      setFocusMinutes(settings.defaultFocusMinutes || 25);
      setBreakMinutes(settings.defaultBreakMinutes || 5);
    }
  }, [settings.defaultFocusMinutes, settings.defaultBreakMinutes, phase]);

  useEffect(() => {
    return () => {
      ambientAudio.stop();
    };
  }, []);

  const topics = useLiveQuery(
    () => db.studyTopics.orderBy('createdAt').toArray(),
    []
  );
  const allSessions = useLiveQuery(
    () => db.studySessions.orderBy('id').reverse().toArray(),
    []
  );
  const activeTasks = useLiveQuery(
    () => db.tasks.filter((t) => !t.completed).toArray(),
    []
  );
  const flashcards = useLiveQuery(
    () => db.flashcards.orderBy('createdAt').reverse().toArray(),
    []
  );
  const topicNotes = useLiveQuery(() => db.topicNotes.toArray(), []);
  const exams = useLiveQuery(
    () => db.examCountdowns.orderBy('examDate').toArray(),
    []
  );

  // Consume linked task handoff from Tasks tab
  useEffect(() => {
    if (typeof initialTaskId === 'number') {
      setLinkedTaskId(initialTaskId);
      setSubTab('focus');
      onConsumedInitialTask?.();
    }
  }, [initialTaskId, onConsumedInitialTask]);

  useEffect(() => {
    if (topics && topics.length > 0 && topics[0].id) {
      if (selectedTopicId === '') setSelectedTopicId(topics[0].id);
      if (noteTopicId === '') setNoteTopicId(topics[0].id);
    }
  }, [topics, selectedTopicId, noteTopicId]);

  useEffect(() => {
    if (!noteTopicId || !topicNotes) return;
    const found = topicNotes.find((n) => n.topicId === noteTopicId);
    setNoteContent(found?.content ?? '');
  }, [noteTopicId, topicNotes]);

  const dailyGoalMin = Math.max(15, settings.dailyStudyGoalMinutes || 120);
  const todaySessions = useMemo(
    () => allSessions?.filter((s) => s.date === today) ?? [],
    [allSessions, today]
  );

  const todayMinutes = Math.round(
    todaySessions.reduce((s, x) => s + x.actualDuration, 0) / 60
  );
  const dailyPct = Math.min(
    100,
    Math.round((todayMinutes / dailyGoalMin) * 100)
  );
  const remainingMin = Math.max(0, dailyGoalMin - todayMinutes);
  const totalHours = (
    (allSessions?.reduce((s, x) => s + x.actualDuration, 0) ?? 0) / 3600
  ).toFixed(1);

  const hydrationWindow = useLiveQuery(
    () => db.hydrationLogs.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );
  const habitLogsWindow = useLiveQuery(
    () => db.habitLogs.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );
  const workoutWindow = useLiveQuery(
    () => db.workoutLogs.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );
  const foodWindow = useLiveQuery(
    () => db.foodLogs.where('date').anyOf(streakWindow).toArray(),
    [streakWindow]
  );

  // Shared 30-day streak calculator matching Overview, Medals Showcase, and Sync Audit
  const studyStreak = useMemo(() => {
    const activeDates = computeActiveDateSet({
      studySessions: allSessions ?? [],
      hydrationLogs: hydrationWindow ?? [],
      habitLogs: habitLogsWindow ?? [],
      workoutLogs: workoutWindow ?? [],
      foodLogs: foodWindow ?? [],
      recoveredDates: settings.recoveredDates,
    });
    return computeConsistencyStreak(activeDates, streakWindow);
  }, [
    allSessions,
    hydrationWindow,
    habitLogsWindow,
    workoutWindow,
    foodWindow,
    settings.recoveredDates,
    streakWindow,
  ]);

  const topicStats = useMemo(() => {
    const map = new Map<number, { minutes: number; count: number }>();
    for (const s of allSessions ?? []) {
      if (!s.topicId) continue;
      const cur = map.get(s.topicId) ?? { minutes: 0, count: 0 };
      cur.minutes += s.actualDuration / 60;
      cur.count += 1;
      map.set(s.topicId, cur);
    }
    return map;
  }, [allSessions]);

  const activeTopic = topics?.find((t) => t.id === selectedTopicId);

  // Keep lock-screen widget metadata aligned with active timer or idle summary
  useEffect(() => {
    if (!settings.lockScreenWidgetEnabled) return;
    if (phase === 'focusing') {
      const timeDisplay =
        timerMode === 'flow'
          ? `${formatTime(elapsed)} Flow`
          : formatTime(plannedSeconds - elapsed);
      lockScreenWidget.updateMetadata({
        title: `${timeDisplay} · ${activeTopic?.title ?? 'Deep Focus'}`,
        subtitle: `${companionMeta.name} Study Timer (${multiplier}x)`,
        statusLine: `Daily Goal ${dailyPct}% · ${todayMinutes}/${dailyGoalMin}m`,
        isPlaying: true,
      });
    } else if (phase === 'break') {
      lockScreenWidget.updateMetadata({
        title: `${formatTime(breakSeconds - elapsed)} · Rest Break`,
        subtitle: `${companionMeta.name} Recovery`,
        statusLine: `Daily Goal ${dailyPct}%`,
        isPlaying: true,
      });
    } else {
      lockScreenWidget.updateMetadata({
        title: `${companionMeta.name} Study Ready`,
        subtitle: `Daily Goal ${dailyPct}% · ${todayMinutes}/${dailyGoalMin}m`,
        statusLine: `${studyStreak}d streak`,
        isPlaying: false,
      });
    }
  }, [
    settings.lockScreenWidgetEnabled,
    phase,
    timerMode,
    elapsed,
    plannedSeconds,
    breakSeconds,
    activeTopic?.title,
    companionMeta.name,
    multiplier,
    dailyPct,
    todayMinutes,
    dailyGoalMin,
    studyStreak,
  ]);

  useEffect(() => {
    const milestone =
      dailyPct >= 100
        ? 100
        : dailyPct >= 75
        ? 75
        : dailyPct >= 50
        ? 50
        : dailyPct >= 25
        ? 25
        : 0;

    if (milestone > lastMilestoneRef.current && milestone > 0) {
      lastMilestoneRef.current = milestone;
      setQuote(
        getMotivationQuote(milestone >= 100 ? 'goalReached' : 'milestone')
      );
    }
  }, [dailyPct]);

  const handleSelectAmbient = (next: AmbientPreset) => {
    setAmbient(next);
    ambientAudio.start(next, ambientVol);
  };

  const handleVolumeChange = (vol: number) => {
    setAmbientVol(vol);
    ambientAudio.setVolume(vol);
  };

  const handleCheerQuote = async () => {
    const spoken = await triggerEnergyBoost({
      activeTab: 'study',
      studyPct: dailyPct,
      streak: studyStreak,
    });
    setQuote({
      text: spoken,
      speaker: companionMeta.name,
      category: dailyPct >= 100 ? 'goalReached' : 'cheer',
    });
  };

  const toggleStudyLockWidget = async () => {
    const next = !settings.lockScreenWidgetEnabled;
    await updateSettings({ lockScreenWidgetEnabled: next });
    if (next) {
      await lockScreenWidget.enable({
        title:
          phase === 'focusing'
            ? `${formatTime(plannedSeconds - elapsed)} · ${activeTopic?.title ?? 'Deep Focus'}`
            : `${companionMeta.name} Study Ready`,
        subtitle: 'Life OS Lock-Screen Widget',
        statusLine: `Daily Goal ${dailyPct}%`,
        isPlaying: phase === 'focusing',
      });
      triggerMood('excited', 'Lock-screen timer controls active!');
    } else {
      lockScreenWidget.disable();
    }
  };

  const adjustDailyGoal = async (delta: number) => {
    const next = Math.max(15, Math.min(600, dailyGoalMin + delta));
    await updateSettings({ dailyStudyGoalMinutes: next });
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTopicTitle.trim();
    if (!title) return;
    const hours = Math.max(0.5, Number(newTopicTargetHours) || 5);
    const id = await db.studyTopics.add({
      title,
      targetMinutes: Math.round(hours * 60),
      color: newTopicColor,
      createdAt: Date.now(),
    });
    setSelectedTopicId(id ?? '');
    setNewTopicTitle('');
    setShowAddTopic(false);
    playSuccessChime();
    triggerMood('excited', `Added topic "${title}" (${hours}h target).`);
  };

  const handleDeleteTopic = async (id?: number) => {
    if (!id) return;
    await db.studyTopics.delete(id);
    if (selectedTopicId === id) setSelectedTopicId('');
    if (historyFilterTopicId === id) setHistoryFilterTopicId('all');
  };

  const logQuickTopicMinutes = async (topic: StudyTopic, mins: number) => {
    if (!topic.id) return;
    await db.studySessions.add({
      date: today,
      sessionType: 'pomodoro',
      plannedDuration: mins * 60,
      actualDuration: mins * 60,
      multiplier: 1,
      distractions: 0,
      points: mins * 10,
      completed: true,
      completedAt: Date.now(),
      createdAt: Date.now(),
      topicId: topic.id,
      topicName: topic.title,
      label: topic.title,
    });
    playSuccessChime();
    await syncTodayWinterArcProgress(today);
    triggerPose('reading', `Logged +${mins}m study for ${topic.title}!`, 4800, {
      silent: true,
    });
  };

  const finishSession = useCallback(
    (isFlowCompletion = false) => {
      const selectedTask = activeTasks?.find((t) => t.id === linkedTaskId);
      const topicObj = topics?.find((t) => t.id === selectedTopicId);
      const resolvedLabel =
        topicObj?.title ||
        selectedTask?.title ||
        (isFlowCompletion ? 'Flow Study' : 'Focused Study');

      const actualDuration = isFlowCompletion
        ? Math.max(60, elapsedRef.current)
        : Math.min(elapsedRef.current || plannedSeconds, plannedSeconds);

      const session: StudySession = {
        date: today,
        sessionType: isFlowCompletion ? 'flow' : 'pomodoro',
        plannedDuration: isFlowCompletion ? actualDuration : plannedSeconds,
        actualDuration,
        multiplier: multiplierRef.current,
        distractions,
        points,
        completed: true,
        completedAt: Date.now(),
        createdAt: Date.now(),
        topicId: topicObj?.id,
        topicName: topicObj?.title,
        label: resolvedLabel,
        notes: sessionNotes.trim() || undefined,
      };

      setLastSession(session);
      playSessionComplete();

      db.studySessions
        .add(session)
        .then(() => syncTodayWinterArcProgress(today))
        .catch((err) => {
          logError('StudyFocus.saveSession', err);
        });

      if (selectedTask?.id && autoCompleteTask) {
        db.tasks
          .update(selectedTask.id, {
            completed: true,
            completedAt: Date.now(),
          })
          .catch((err) => logError('StudyFocus.completeLinkedTask', err));
        setLinkedTaskId('');
      }

      if (!isFlowCompletion && autoStartBreak) {
        setElapsed(0);
        setPhase('break');
        triggerPose(
          'stretch',
          `Block complete! Auto-starting ${breakMinutes}m recovery break.`,
          5200,
          { silent: true }
        );
      } else {
        setPhase('completed');
        triggerPose(
          'stretch',
          `Block finished for ${resolvedLabel}! Take a quick stretch.`,
          5200,
          { silent: true }
        );
      }
    },
    [
      activeTasks,
      autoCompleteTask,
      autoStartBreak,
      breakMinutes,
      distractions,
      linkedTaskId,
      plannedSeconds,
      points,
      selectedTopicId,
      sessionNotes,
      today,
      topics,
      triggerPose,
    ]
  );

  // Active focus stopwatch/countdown + tab-switch distraction detector
  useEffect(() => {
    if (phase !== 'focusing') return;

    let intervalId: number | null = null;

    const start = () => {
      if (intervalId !== null) return;
      intervalId = window.setInterval(() => {
        setElapsed((prev) => prev + 1);
        setFocusStreak((prev) => prev + 1);
        setPoints((prev) => prev + multiplierRef.current);
      }, 1000);
    };

    const stop = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    start();

    const handleVisibility = () => {
      if (document.hidden) {
        hiddenSinceRef.current = Date.now();
        stop();
      } else {
        const awayMs = hiddenSinceRef.current
          ? Date.now() - hiddenSinceRef.current
          : 0;
        hiddenSinceRef.current = null;

        if (awayMs >= RESET_THRESHOLD_MS) {
          setFocusStreak(0);
          setDistractions((prev) => prev + 1);
          setWarning(`Away ${Math.round(awayMs / 1000)}s — multiplier reset`);
          playDistraction();
          triggerPose(
            'surprised',
            'Whoa! Welcome back — focus multiplier reset.',
            4800,
            { silent: true }
          );
          window.setTimeout(() => setWarning(null), 4000);
        } else if (awayMs >= GRACE_THRESHOLD_MS) {
          setWarning(`Paused briefly (${Math.round(awayMs / 1000)}s)`);
          window.setTimeout(() => setWarning(null), 2000);
        }

        start();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [phase, triggerPose]);

  useEffect(() => {
    if (phase !== 'break') return;
    const interval = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  useEffect(() => {
    if (phase === 'break' && elapsed >= breakSeconds) {
      playSessionComplete();
      triggerPose(
        'stretch',
        'Break finished! Refreshed and ready for the next topic.',
        4800,
        { silent: true }
      );
      setPhase('idle');
      setElapsed(0);
    }
  }, [phase, elapsed, breakSeconds, triggerPose]);

  useEffect(() => {
    if (
      phase === 'focusing' &&
      timerMode === 'pomodoro' &&
      elapsed >= plannedSeconds &&
      !finishedRef.current
    ) {
      finishedRef.current = true;
      finishSession(false);
    }
  }, [phase, timerMode, elapsed, plannedSeconds, finishSession]);

  const startSession = () => {
    setElapsed(0);
    setFocusStreak(0);
    setPoints(0);
    setDistractions(0);
    setLastSession(null);
    setWarning(null);
    finishedRef.current = false;
    setPhase('focusing');
    setQuote(getMotivationQuote('start'));
    playSessionStart();
    triggerPose(
      'reading',
      timerMode === 'flow'
        ? `Flowtime started${activeTopic ? ` on ${activeTopic.title}` : ''}!`
        : `Reading & locked in for ${focusMinutes}m${activeTopic ? ` on ${activeTopic.title}` : ''}.`,
      5200,
      { silent: true }
    );
  };

  const completeFlowSession = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    finishSession(true);
  };

  const startBreak = () => {
    setElapsed(0);
    setPhase('break');
    triggerPose('stretch', 'Break started! Stand up and stretch with Miyabi.', 5200);
  };

  const cancelSession = () => {
    if (elapsed >= 10) {
      const selectedTask = activeTasks?.find((t) => t.id === linkedTaskId);
      const topicObj = topics?.find((t) => t.id === selectedTopicId);
      const snapshot: StudySession = {
        date: today,
        sessionType: 'pomodoro',
        plannedDuration: plannedSeconds,
        actualDuration: elapsed,
        multiplier,
        distractions,
        points,
        completed: false,
        completedAt: Date.now(),
        createdAt: Date.now(),
        topicId: topicObj?.id,
        topicName: topicObj?.title,
        label: topicObj?.title || selectedTask?.title || 'Partial Study',
        notes: sessionNotes.trim() || undefined,
      };
      db.studySessions
        .add(snapshot)
        .catch((err) => logError('StudyFocus.savePartialSession', err));
    }

    setPhase('idle');
    setElapsed(0);
    setFocusStreak(0);
    setPoints(0);
    setDistractions(0);
    setWarning(null);
    finishedRef.current = false;
  };

  const deleteSession = async (id?: number) => {
    if (!id) return;
    await db.studySessions.delete(id);
  };

  const filteredSessions = useMemo(() => {
    if (!allSessions) return [];
    const list =
      historyFilterTopicId === 'all'
        ? allSessions
        : allSessions.filter((s) => s.topicId === historyFilterTopicId);
    return list.slice(0, 12);
  }, [allSessions, historyFilterTopicId]);

  const weeklyFocusBars = useMemo(
    () => buildWeeklyFocusBars(allSessions ?? [], last7),
    [allSessions, last7]
  );

  const weeklyTotalMinutes = weeklyFocusBars.reduce((sum, b) => sum + b.mins, 0);

  const addBrainDumpThought = (e: React.FormEvent) => {
    e.preventDefault();
    const text = brainDumpInput.trim();
    if (!text) return;
    setBrainDumps((prev) => [{ id: `${Date.now()}`, text }, ...prev]);
    setBrainDumpInput('');
  };

  const convertBrainDumpToTask = async (thought: { id: string; text: string }) => {
    await db.tasks.add({
      title: thought.text,
      category: 'mind',
      priority: 'medium',
      completed: false,
      createdAt: Date.now(),
    });
    setBrainDumps((prev) => prev.filter((item) => item.id !== thought.id));
    playSuccessChime();
    triggerMood('excited', `Saved "${thought.text}" to Tasks!`);
  };

  const topicFilteredFlashcards = useMemo(() => {
    if (!flashcards) return [];
    return fcTopicId === 'all'
      ? flashcards
      : flashcards.filter((c) => c.topicId === fcTopicId);
  }, [flashcards, fcTopicId]);

  const dueFlashcards = useMemo(() => {
    const now = Date.now();
    return topicFilteredFlashcards.filter(
      (c) => !c.nextReviewAt || c.nextReviewAt <= now
    );
  }, [topicFilteredFlashcards]);

  const reviewQueue = fcDueOnly ? dueFlashcards : topicFilteredFlashcards;

  const currentCard: Flashcard | undefined =
    reviewQueue.length > 0
      ? reviewQueue[fcIndex % reviewQueue.length]
      : undefined;

  const masteredCount = topicFilteredFlashcards.filter(
    (c) => c.mastery === 'mastered'
  ).length;

  const handleAddFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    const front = fcFront.trim();
    const back = fcBack.trim();
    const targetTopicId =
      fcTopicId !== 'all'
        ? fcTopicId
        : typeof selectedTopicId === 'number'
        ? selectedTopicId
        : topics?.[0]?.id;
    if (!front || !back || !targetTopicId) return;
    await db.flashcards.add({
      topicId: targetTopicId,
      front,
      back,
      mastery: 'new',
      reviewsCount: 0,
      nextReviewAt: Date.now(),
      intervalDays: 0,
      easeFactor: 2.5,
      createdAt: Date.now(),
    });
    setFcFront('');
    setFcBack('');
    playSuccessChime();
    triggerPose('reading', 'Flashcard added to active-recall deck.', 4400, {
      silent: true,
    });
  };

  const handleBulkImportFlashcards = async () => {
    const targetTopicId =
      fcTopicId !== 'all'
        ? fcTopicId
        : typeof selectedTopicId === 'number'
        ? selectedTopicId
        : topics?.[0]?.id;
    if (!targetTopicId || !fcBulkText.trim()) return;

    const parsed = parseBulkFlashcards(fcBulkText, targetTopicId);
    if (parsed.length === 0) return;
    await db.flashcards.bulkAdd(parsed as Flashcard[]);
    setFcBulkText('');
    setFcBulkOpen(false);
    playSuccessChime();
    triggerPose(
      'reading',
      `Imported ${parsed.length} flashcards for spaced repetition!`,
      4600,
      { silent: true }
    );
  };

  const rateFlashcardSM2 = async (card: Flashcard, quality: SM2Quality) => {
    if (!card.id) return;
    const sm2 = computeNextSM2(card, quality);
    await db.flashcards.update(card.id, {
      mastery: sm2.mastery,
      reviewsCount: (card.reviewsCount || 0) + 1,
      lastReviewedAt: Date.now(),
      nextReviewAt: sm2.nextReviewAt,
      intervalDays: sm2.intervalDays,
      easeFactor: sm2.easeFactor,
    });
    if (quality === 'easy' || sm2.mastery === 'mastered') {
      playSuccessChime();
      triggerPose('reading', 'Strong recall! Next review scheduled.', 4200, {
        silent: true,
      });
    }
    setFcFlipped(false);
    setFcTypedAnswer('');
    setFcIndex((i) => (fcDueOnly ? 0 : i + 1));
  };

  const handleSaveTopicNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof noteTopicId !== 'number') return;
    const existing = topicNotes?.find((n) => n.topicId === noteTopicId);
    if (existing?.id) {
      await db.topicNotes.update(existing.id, {
        content: noteContent,
        updatedAt: Date.now(),
      });
    } else {
      await db.topicNotes.add({
        topicId: noteTopicId,
        content: noteContent,
        updatedAt: Date.now(),
      });
    }
    setNoteSaved(true);
    playSuccessChime();
    triggerPose('reading', 'Study notes saved cleanly!', 4200, { silent: true });
    window.setTimeout(() => setNoteSaved(false), 2000);
  };

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = examTitle.trim();
    if (!title || !examDate) return;
    await db.examCountdowns.add({
      title,
      examDate,
      topicId: typeof examTopicId === 'number' ? examTopicId : undefined,
      targetHours: Math.max(1, Number(examTargetHours) || 10),
      createdAt: Date.now(),
    });
    setExamTitle('');
    playSuccessChime();
    triggerMood('excited', `Added exam countdown: ${title}`);
  };

  const linkedTask = activeTasks?.find((t) => t.id === linkedTaskId);
  const topicById = useMemo(
    () => new Map((topics ?? []).map((t) => [t.id, t])),
    [topics]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Study Hub
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daily goal · Topic mastery · Flashcards · Notes &amp; Exam countdown
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <MiniStat
            label="Today"
            value={`${todayMinutes}m`}
            accent="text-blue-700 dark:text-sky-300"
          />
          <MiniStat
            label="Goal"
            value={`${dailyPct}%`}
            accent="text-rose-600 dark:text-rose-300"
          />
          <MiniStat
            label="Streak"
            value={`${studyStreak}d`}
            accent="text-emerald-600 dark:text-emerald-300"
          />
          <MiniStat
            label="Total"
            value={`${totalHours}h`}
            accent="text-slate-800 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="flex overflow-x-auto sm:inline-flex rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-white dark:bg-[#13192D] p-1 gap-1 shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('focus')}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            subTab === 'focus'
              ? 'neon-btn'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookMarked className="h-3.5 w-3.5" />
          Focus &amp; Topics
        </button>
        <button
          type="button"
          onClick={() => setSubTab('flashcards')}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            subTab === 'flashcards'
              ? 'neon-btn'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Flashcards ({flashcards?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('exams')}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            subTab === 'exams'
              ? 'neon-btn'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          Exams &amp; Notes ({exams?.length ?? 0})
        </button>
      </div>

      {subTab === 'focus' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            <section className="lg:col-span-7 anime-card anime-card-tint-cobalt neon-frame p-4 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                      Daily Study Goal
                    </h2>
                    <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {todayMinutes} / {dailyGoalMin} min ·{' '}
                      {remainingMin === 0
                        ? 'Goal reached today!'
                        : `${remainingMin} min left to 100%`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustDailyGoal(-15)}
                      className="h-9 w-9 rounded-xl border border-[#E4E1D8] dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-blue-600"
                      aria-label="Decrease daily study goal by 15 minutes"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="tabular-nums font-mono text-xs font-bold px-2 text-slate-800 dark:text-slate-100">
                      {dailyGoalMin}m
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustDailyGoal(15)}
                      className="h-9 w-9 rounded-xl border border-[#E4E1D8] dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-blue-600"
                      aria-label="Increase daily study goal by 15 minutes"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="relative h-3.5 w-full rounded-full bg-slate-100 dark:bg-[#0D0E1A] overflow-hidden">
                  <div
                    className="h-full rounded-full neon-progress-fill transition-all duration-300"
                    style={{ width: `${dailyPct}%` }}
                  />
                </div>

                <div className="tabular-nums flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
                  <span>0%</span>
                  <span className={dailyPct >= 25 ? 'text-blue-700 dark:text-sky-300 font-semibold' : ''}>
                    25%
                  </span>
                  <span className={dailyPct >= 50 ? 'text-blue-700 dark:text-sky-300 font-semibold' : ''}>
                    50%
                  </span>
                  <span className={dailyPct >= 75 ? 'text-rose-600 dark:text-rose-300 font-semibold' : ''}>
                    75%
                  </span>
                  <span className={dailyPct >= 100 ? 'text-emerald-600 dark:text-emerald-300 font-bold' : ''}>
                    100%
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#FBF9F6] dark:bg-[#0D0E1A]/85 border border-[#E4E1D8] dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                    &ldquo;{quote.text}&rdquo;
                  </p>
                  <div className="text-[11px] text-blue-700 dark:text-sky-300 mt-1 font-medium">
                    {quote.speaker}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCheerQuote}
                  className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-400/35 bg-white dark:bg-[#13192D] px-3.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-400/10 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Energy Boost
                </button>
              </div>
            </section>

            <section className="lg:col-span-5 relative anime-card overflow-hidden min-h-[210px] flex items-end">
              <img
                src={STUDY_HERO_SRC}
                alt="2D anime study studio desk"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
              <div className="relative z-10 w-full p-4 flex items-center gap-3">
                <CompanionAvatar
                  size={56}
                  mood={mood}
                  animated={
                    settings.animationsEnabled &&
                    settings.animationLevel === 'smooth'
                  }
                  onClick={handleCheerQuote}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-sky-300">
                    {companionMeta.name} ·{' '}
                    {phase === 'focusing'
                      ? 'Focusing With You'
                      : phase === 'break'
                      ? 'Break Time'
                      : dailyPct >= 100
                      ? 'Daily Goal Cleared'
                      : 'Desk Ready'}
                  </div>
                  <p className="text-xs text-slate-100 mt-0.5 truncate">
                    {activeTopic
                      ? `Active topic: ${activeTopic.title}`
                      : 'Select or add a topic below to track mastery.'}
                  </p>
                </div>
              </div>
            </section>
          </div>

          <section className="anime-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookMarked className="h-4 w-4 text-blue-700 dark:text-sky-300" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Topic Tracker
                </h2>
                <span className="text-xs text-slate-400">
                  · Click a topic to lock focus onto it
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTopic((v) => !v)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                New Topic
              </button>
            </div>

            {showAddTopic && (
              <form
                onSubmit={handleAddTopic}
                className="rounded-xl border border-blue-300/60 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Topic / Subject Name
                  </label>
                  <input
                    value={newTopicTitle}
                    onChange={(e) => setNewTopicTitle(e.target.value)}
                    placeholder="e.g., Calculus, React, Japanese N4"
                    required
                    className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Goal (hrs)
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={newTopicTargetHours}
                    onChange={(e) => setNewTopicTargetHours(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3 text-sm text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Color
                  </label>
                  <div className="flex items-center gap-1.5 h-[40px]">
                    {(Object.keys(TOPIC_COLORS) as TopicColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewTopicColor(c)}
                        className={`h-7 w-7 rounded-full ${TOPIC_COLORS[c].dot} transition-transform ${
                          newTopicColor === c
                            ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                        aria-label={TOPIC_COLORS[c].label}
                      />
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="w-full min-h-[40px] rounded-xl neon-btn text-xs font-bold"
                  >
                    Save Topic
                  </button>
                </div>
              </form>
            )}

            {topics && topics.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-4">
                No topics yet. Add your first subject above to track goal completion.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {topics?.map((topic) => {
                  const stat = topic.id ? topicStats.get(topic.id) : undefined;
                  const doneMin = Math.round(stat?.minutes ?? 0);
                  const pct = Math.min(
                    100,
                    Math.round((doneMin / Math.max(1, topic.targetMinutes)) * 100)
                  );
                  const isSelected = topic.id === selectedTopicId;
                  const style = TOPIC_COLORS[topic.color] ?? TOPIC_COLORS.cyan;

                  return (
                    <div
                      key={topic.id}
                      onClick={() => topic.id && setSelectedTopicId(topic.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (topic.id) setSelectedTopicId(topic.id);
                        }
                      }}
                      className={`rounded-xl border p-3.5 cursor-pointer transition-all duration-150 ${
                        isSelected
                          ? 'border-blue-700 dark:border-sky-300 bg-blue-50/50 dark:bg-sky-300/10 shadow-sm'
                          : 'border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/75 hover:border-blue-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`h-2.5 w-2.5 rounded-full ${style.dot} shrink-0`} />
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {topic.title}
                            </span>
                          </div>
                          <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {doneMin}m / {topic.targetMinutes}m ·{' '}
                            <span className={`font-semibold ${style.badge}`}>
                              {pct}%
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTopic(topic.id);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-500"
                          aria-label={`Delete topic ${topic.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden mt-3">
                        <div
                          className={`h-full rounded-full ${style.bar} transition-all duration-300`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div
                        className="mt-3 flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="tabular-nums text-[11px] text-slate-400">
                          {stat?.count ?? 0} sessions
                        </span>
                        <button
                          type="button"
                          onClick={() => logQuickTopicMinutes(topic, 15)}
                          className="min-h-[30px] rounded-lg border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600"
                        >
                          +15m Quick Log
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 anime-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E4E1D8] dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5">
                  {AMBIENT_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = ambient === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleSelectAmbient(opt.key)}
                        className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold border transition-colors ${
                          active
                            ? 'neon-btn border-transparent'
                            : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-300 border-[#E4E1D8] dark:border-slate-800 hover:border-blue-600'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {opt.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={toggleStudyLockWidget}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold border transition-colors whitespace-nowrap ${
                      settings.lockScreenWidgetEnabled
                        ? 'border-blue-700 bg-blue-50 dark:bg-sky-400/15 text-blue-700 dark:text-sky-300'
                        : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-300 border-[#E4E1D8] dark:border-slate-800'
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Lock Display
                  </button>
                </div>
                <div className="flex items-center gap-2 w-28">
                  <Volume2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={ambientVol}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    disabled={ambient === 'off'}
                    aria-label="Ambient volume"
                    className="w-full accent-blue-700 disabled:opacity-40"
                  />
                </div>
              </div>

              {phase === 'idle' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl bg-[#FBF9F6] dark:bg-[#0D0E1A] border border-[#E4E1D8] dark:border-slate-800 p-1">
                      <button
                        type="button"
                        onClick={() => setTimerMode('pomodoro')}
                        className={`min-h-[32px] px-3 rounded-lg text-xs font-bold transition-all ${
                          timerMode === 'pomodoro'
                            ? 'neon-btn'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Pomodoro
                      </button>
                      <button
                        type="button"
                        onClick={() => setTimerMode('flow')}
                        className={`min-h-[32px] px-3 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1 ${
                          timerMode === 'flow'
                            ? 'neon-btn'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        Flowtime (Open)
                      </button>
                    </div>

                    {timerMode === 'pomodoro' && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoStartBreak}
                          onChange={(e) => setAutoStartBreak(e.target.checked)}
                          className="rounded accent-blue-700"
                        />
                        Auto-start {breakMinutes}m break
                      </label>
                    )}
                  </div>

                  {timerMode === 'pomodoro' ? (
                    <div className="grid grid-cols-4 gap-2">
                      {PRESET_MINUTES.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setFocusMinutes(mins)}
                          className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold transition-colors ${
                            focusMinutes === mins
                              ? 'neon-btn border-transparent'
                              : 'bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-700 dark:text-slate-200 border-[#E4E1D8] dark:border-slate-800 hover:border-blue-600'
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-blue-200 dark:border-sky-400/30 bg-blue-50/50 dark:bg-sky-400/10 p-3 text-xs text-slate-700 dark:text-slate-200">
                      <strong>Flowtime Mode:</strong> Counts up without jarring alarms so you can ride deep focus as long as you want. Stop anytime after 1 minute to log full minutes &amp; earn a proportional rest break.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {timerMode === 'pomodoro' ? (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Custom Minutes
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={180}
                          value={focusMinutes}
                          onChange={(e) =>
                            setFocusMinutes(Math.max(1, Number(e.target.value) || 25))
                          }
                          className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100 font-mono"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Break Length (mins)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={45}
                          value={breakMinutes}
                          onChange={(e) =>
                            setBreakMinutes(Math.max(1, Number(e.target.value) || 5))
                          }
                          className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100 font-mono"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Link Task (Optional)
                      </label>
                      <select
                        value={linkedTaskId}
                        onChange={(e) =>
                          setLinkedTaskId(
                            e.target.value ? Number(e.target.value) : ''
                          )
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
                      >
                        <option value="">No linked task</option>
                        {activeTasks?.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {linkedTask && (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoCompleteTask}
                        onChange={(e) => setAutoCompleteTask(e.target.checked)}
                        className="rounded accent-blue-700"
                      />
                      Auto-complete &ldquo;{linkedTask.title}&rdquo; when finished
                    </label>
                  )}

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Session Intent / Key Notes
                    </label>
                    <textarea
                      rows={2}
                      value={sessionNotes}
                      onChange={(e) => setSessionNotes(e.target.value)}
                      placeholder="What specific goal or chapter are you finishing this block?"
                      className="w-full rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={startSession}
                    className="w-full min-h-[48px] rounded-xl neon-btn font-bold text-sm inline-flex items-center justify-center gap-2"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {timerMode === 'flow'
                      ? 'Start Open Flow Session'
                      : `Start ${focusMinutes}m Focus`}
                    {activeTopic ? ` · ${activeTopic.title}` : ''}
                  </button>
                </div>
              )}

              {phase === 'focusing' && (
                <div className="space-y-5 text-center">
                  {warning && (
                    <div className="rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/60 p-3 flex items-center justify-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{warning}</span>
                    </div>
                  )}

                  <div className="text-xs font-semibold text-blue-700 dark:text-sky-300">
                    {activeTopic?.title ?? 'Focused Study'} ·{' '}
                    {timerMode === 'flow' ? 'Flowtime' : 'Pomodoro'} · {multiplier}x Multiplier
                  </div>

                  <div className="relative mx-auto flex h-48 w-48 items-center justify-center">
                    <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
                      <circle
                        cx="90"
                        cy="90"
                        r="80"
                        fill="none"
                        stroke="currentColor"
                        className="text-slate-100 dark:text-slate-800"
                        strokeWidth="8"
                      />
                      <circle
                        cx="90"
                        cy="90"
                        r="80"
                        fill="none"
                        stroke="var(--neon-primary)"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 80}
                        strokeDashoffset={
                          timerMode === 'flow'
                            ? 2 * Math.PI * 80 * (1 - ((elapsed % 300) / 300))
                            : 2 * Math.PI * 80 * (1 - Math.min(1, elapsed / plannedSeconds))
                        }
                        className="transition-all duration-1000 linear"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="tabular-nums font-mono text-4xl font-bold text-slate-900 dark:text-slate-50">
                        {timerMode === 'flow'
                          ? formatTime(elapsed)
                          : formatTime(Math.max(0, plannedSeconds - elapsed))}
                      </span>
                      <span className="tabular-nums text-xs text-emerald-600 dark:text-emerald-300 mt-1 font-semibold">
                        {points} pts
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/80 p-3 text-left space-y-2">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <ListPlus className="h-3.5 w-3.5 text-blue-600 dark:text-sky-300" />
                      Brain Dump (capture stray thoughts without losing focus)
                    </div>
                    <form onSubmit={addBrainDumpThought} className="flex gap-2">
                      <input
                        value={brainDumpInput}
                        onChange={(e) => setBrainDumpInput(e.target.value)}
                        placeholder="Quick thought or task for later..."
                        className="flex-1 min-h-[36px] rounded-lg border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3 text-xs text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="min-h-[36px] px-3 rounded-lg neon-btn text-[11px] font-bold"
                      >
                        Capture
                      </button>
                    </form>
                    {brainDumps.length > 0 && (
                      <div className="space-y-1.5 max-h-28 overflow-y-auto pt-1">
                        {brainDumps.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 text-xs rounded-lg bg-white dark:bg-[#13192D] px-2.5 py-1.5 border border-[#E4E1D8] dark:border-slate-800"
                          >
                            <span className="truncate text-slate-700 dark:text-slate-200">
                              {item.text}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => convertBrainDumpToTask(item)}
                                className="text-[10px] font-bold text-blue-700 dark:text-sky-300 hover:underline px-1.5"
                              >
                                + Task
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setBrainDumps((prev) =>
                                    prev.filter((d) => d.id !== item.id)
                                  )
                                }
                                className="text-slate-400 hover:text-rose-500"
                                aria-label="Remove thought"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {timerMode === 'flow' && elapsed >= 60 && (
                      <button
                        type="button"
                        onClick={completeFlowSession}
                        className="min-h-[42px] inline-flex items-center gap-2 rounded-xl neon-btn px-5 py-2 text-xs font-bold"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Complete &amp; Save Flow
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={cancelSession}
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 px-5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-rose-500"
                    >
                      <Square className="h-3.5 w-3.5" />
                      {timerMode === 'flow' && elapsed < 60
                        ? 'Discard (<1m)'
                        : 'End Early'}
                    </button>
                  </div>
                </div>
              )}

              {phase === 'break' && (
                <div className="py-6 text-center space-y-5">
                  <Coffee className="h-10 w-10 text-emerald-500 mx-auto" />
                  <div>
                    <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                      Rest Break
                    </div>
                    <div className="tabular-nums font-mono text-4xl font-bold text-slate-900 dark:text-slate-50 mt-1">
                      {formatTime(Math.max(0, breakSeconds - elapsed))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPhase('idle');
                      setElapsed(0);
                    }}
                    className="min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 px-5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Skip Break
                  </button>
                </div>
              )}

              {phase === 'completed' && lastSession && (
                <div className="py-4 text-center space-y-4">
                  <div className="flex justify-center">
                    <CompanionAvatar size={76} mood="celebrate" animated />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                      Focus Block Complete!
                    </h2>
                    <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {lastSession.topicName || lastSession.label} ·{' '}
                      {Math.round(lastSession.actualDuration / 60)}m · +
                      {lastSession.points} pts
                    </p>
                  </div>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={startBreak}
                      className="flex-1 min-h-[44px] rounded-xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-200 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Coffee className="h-4 w-4" />
                      Take {breakMinutes}m Break
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhase('idle');
                        setElapsed(0);
                      }}
                      className="flex-1 min-h-[44px] rounded-xl neon-btn font-bold text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Next Block
                    </button>
                  </div>
                </div>
              )}
            </section>

            <section className="lg:col-span-5 anime-card p-5 space-y-4">
              <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/75 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <BarChart3 className="h-3.5 w-3.5 text-blue-700 dark:text-sky-300" />
                    7-Day Focus Trend
                  </span>
                  <span className="tabular-nums font-mono font-bold text-blue-700 dark:text-sky-300">
                    {weeklyTotalMinutes}m this week
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5 items-end h-16 pt-1">
                  {weeklyFocusBars.map((bar) => (
                    <div
                      key={bar.date}
                      className="flex flex-col items-center justify-end h-full gap-1"
                      title={`${bar.date}: ${bar.mins}m`}
                    >
                      <div className="w-full flex-1 flex items-end justify-center">
                        <div
                          className={`w-full max-w-[20px] rounded-t-md transition-all ${
                            bar.date === today
                              ? 'neon-progress-fill'
                              : bar.mins > 0
                              ? 'bg-blue-600/75 dark:bg-sky-400/75'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                          style={{ height: `${Math.max(10, bar.pct)}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium">
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Recent Study Log
                </h2>
                <select
                  value={historyFilterTopicId === 'all' ? 'all' : String(historyFilterTopicId)}
                  onChange={(e) =>
                    setHistoryFilterTopicId(
                      e.target.value === 'all' ? 'all' : Number(e.target.value)
                    )
                  }
                  aria-label="Filter study log by topic"
                  className="rounded-lg border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All Topics</option>
                  {topics?.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>

              {filteredSessions.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                  No logged study blocks yet. Complete a timer or use +15m Quick Log!
                </p>
              ) : (
                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {filteredSessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/75 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          <CheckSquare
                            className={`h-3.5 w-3.5 shrink-0 ${
                              s.completed ? 'text-emerald-500' : 'text-amber-500'
                            }`}
                          />
                          <span className="truncate">
                            {s.topicName || s.label || 'Focus Session'}
                          </span>
                          {s.sessionType === 'flow' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-sky-400/20 text-blue-700 dark:text-sky-200 shrink-0">
                              Flow
                            </span>
                          )}
                        </div>
                        <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {s.date} · {Math.round(s.actualDuration / 60)}m · {s.points} pts
                        </div>
                        {s.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 italic truncate mt-0.5">
                            &ldquo;{s.notes}&rdquo;
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteSession(s.id)}
                        className="p-2 text-slate-400 hover:text-rose-500"
                        aria-label="Delete session"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {subTab === 'flashcards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 anime-card neon-frame p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Spaced Repetition Deck (SM-2)
                </h2>
                <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                  {dueFlashcards.length} due now · {masteredCount} / {topicFilteredFlashcards.length} mastered
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFcDueOnly((v) => !v);
                    setFcIndex(0);
                    setFcFlipped(false);
                  }}
                  className={`min-h-[36px] px-2.5 rounded-xl text-xs font-bold border transition-colors ${
                    fcDueOnly
                      ? 'neon-btn border-transparent'
                      : 'border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Due Only ({dueFlashcards.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFcTypeMode((v) => !v)}
                  className={`min-h-[36px] px-2.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 transition-colors ${
                    fcTypeMode
                      ? 'border-blue-600 bg-blue-50 dark:bg-sky-400/15 text-blue-700 dark:text-sky-200'
                      : 'border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] text-slate-600 dark:text-slate-300'
                  }`}
                  title="Type your answer before revealing"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                  Type Check
                </button>
                <select
                  value={fcTopicId === 'all' ? 'all' : String(fcTopicId)}
                  onChange={(e) => {
                    setFcTopicId(
                      e.target.value === 'all' ? 'all' : Number(e.target.value)
                    );
                    setFcIndex(0);
                    setFcFlipped(false);
                    setFcTypedAnswer('');
                  }}
                  aria-label="Filter flashcards by topic"
                  className="min-h-[36px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  <option value="all">All Topics</option>
                  {topics?.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {currentCard ? (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setFcFlipped((f) => !f)}
                  className="w-full min-h-[200px] rounded-2xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-6 flex flex-col items-center justify-center text-center gap-3 hover:border-blue-600 transition-colors"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-sky-300">
                    {topicById.get(currentCard.topicId)?.title ?? 'Topic'} ·{' '}
                    {fcFlipped ? 'Answer' : 'Prompt'} ·{' '}
                    {currentCard.intervalDays ? `${currentCard.intervalDays}d interval` : 'New'}
                  </span>
                  <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 max-w-md leading-relaxed">
                    {fcFlipped ? currentCard.back : currentCard.front}
                  </p>
                  <span className="text-xs text-slate-400">
                    {fcFlipped ? 'Rate your recall below' : 'Tap card to reveal answer'}
                  </span>
                </button>

                {fcTypeMode && (
                  <div className="space-y-1.5">
                    <input
                      value={fcTypedAnswer}
                      onChange={(e) => setFcTypedAnswer(e.target.value)}
                      placeholder="Type your recall answer before revealing..."
                      className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#0D0E1A] px-3.5 text-sm text-slate-900 dark:text-slate-100"
                    />
                    {fcFlipped && fcTypedAnswer.trim() && (
                      <div className="text-xs px-1 text-slate-600 dark:text-slate-300">
                        Your recall:{' '}
                        <span className="font-semibold text-blue-700 dark:text-sky-300">
                          {fcTypedAnswer}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => rateFlashcardSM2(currentCard, 'again')}
                    className="min-h-[44px] rounded-xl border border-rose-300 dark:border-rose-400/40 bg-rose-50/70 dark:bg-rose-500/10 text-xs font-bold text-rose-700 dark:text-rose-200 px-2"
                  >
                    Again (10m)
                  </button>
                  <button
                    type="button"
                    onClick={() => rateFlashcardSM2(currentCard, 'hard')}
                    className="min-h-[44px] rounded-xl border border-amber-300 dark:border-amber-400/40 bg-amber-50/70 dark:bg-amber-500/10 text-xs font-bold text-amber-800 dark:text-amber-200 px-2"
                  >
                    Hard ({computeNextSM2(currentCard, 'hard').intervalDays}d)
                  </button>
                  <button
                    type="button"
                    onClick={() => rateFlashcardSM2(currentCard, 'good')}
                    className="min-h-[44px] rounded-xl border border-emerald-300 dark:border-emerald-400/40 bg-emerald-50/70 dark:bg-emerald-500/10 text-xs font-bold text-emerald-700 dark:text-emerald-200 px-2"
                  >
                    Good ({computeNextSM2(currentCard, 'good').intervalDays}d)
                  </button>
                  <button
                    type="button"
                    onClick={() => rateFlashcardSM2(currentCard, 'easy')}
                    className="min-h-[44px] rounded-xl neon-btn text-xs font-bold px-2"
                  >
                    Easy ({computeNextSM2(currentCard, 'easy').intervalDays}d)
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-2.5">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {fcDueOnly && topicFilteredFlashcards.length > 0
                    ? 'All cards in this topic are caught up for now!'
                    : 'No flashcards in this topic yet. Create or bulk-import on the right!'}
                </p>
                {fcDueOnly && topicFilteredFlashcards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFcDueOnly(false);
                      setFcIndex(0);
                    }}
                    className="text-xs font-bold text-blue-700 dark:text-sky-300 hover:underline"
                  >
                    Review all {topicFilteredFlashcards.length} cards anyway
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 anime-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Add Flashcard
              </h2>
              <button
                type="button"
                onClick={() => setFcBulkOpen((v) => !v)}
                className="min-h-[32px] px-2.5 rounded-lg border border-[#E4E1D8] dark:border-slate-700 text-[11px] font-bold text-blue-700 dark:text-sky-300 inline-flex items-center gap-1 hover:border-blue-600"
              >
                <Upload className="h-3 w-3" />
                {fcBulkOpen ? 'Single Card' : 'Bulk Import'}
              </button>
            </div>

            {fcBulkOpen ? (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Paste one card per line using <code>Front | Back</code> or{' '}
                  <code>Term :: Definition</code>.
                </p>
                <textarea
                  rows={5}
                  value={fcBulkText}
                  onChange={(e) => setFcBulkText(e.target.value)}
                  placeholder={`Spaced repetition | Reviewing just before forgetting\nATP synthase :: Enzyme generating ATP in mitochondria`}
                  className="w-full rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleBulkImportFlashcards}
                  className="w-full min-h-[42px] rounded-xl neon-btn text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import Flashcards
                </button>
              </div>
            ) : (
              <form onSubmit={handleAddFlashcard} className="space-y-3">
                <input
                  required
                  value={fcFront}
                  onChange={(e) => setFcFront(e.target.value)}
                  placeholder="Front: Question or concept..."
                  className="w-full min-h-[42px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-sm text-slate-900 dark:text-slate-100"
                />
                <textarea
                  required
                  rows={2}
                  value={fcBack}
                  onChange={(e) => setFcBack(e.target.value)}
                  placeholder="Back: Answer, formula, or key insight..."
                  className="w-full rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3 text-sm text-slate-900 dark:text-slate-100 resize-none"
                />
                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-xl neon-btn text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  Save Flashcard
                </button>
              </form>
            )}

            <div className="space-y-2 max-h-60 overflow-y-auto pt-2 border-t border-[#E4E1D8] dark:border-slate-800">
              {topicFilteredFlashcards.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/70 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {c.front}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {c.mastery} · {c.reviewsCount} reviews
                      {c.intervalDays ? ` · ${c.intervalDays}d` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => c.id && db.flashcards.delete(c.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                    aria-label="Delete flashcard"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subTab === 'exams' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-6 anime-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-700 dark:text-sky-300" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Topic Study Notes
                </h2>
              </div>
              <select
                value={noteTopicId === '' ? '' : String(noteTopicId)}
                onChange={(e) =>
                  setNoteTopicId(e.target.value ? Number(e.target.value) : '')
                }
                aria-label="Select topic for notes"
                className="min-h-[38px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                {topics?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleSaveTopicNote} className="space-y-3">
              <textarea
                rows={8}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write summaries, key formulas, weak areas, or revision checklists for this topic..."
                className="w-full rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3.5 text-sm text-slate-900 dark:text-slate-100 leading-relaxed"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-emerald-600 dark:text-emerald-300 font-semibold">
                  {noteSaved ? 'Saved locally!' : ''}
                </span>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl neon-btn px-5 text-xs font-bold"
                >
                  Save Note
                </button>
              </div>
            </form>
          </section>

          <section className="lg:col-span-6 anime-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-rose-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Exam &amp; Deadline Countdowns
              </h2>
            </div>

            <form
              onSubmit={handleAddExam}
              className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="sm:col-span-5">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Exam / Milestone
                </label>
                <input
                  required
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="e.g., Linear Algebra Midterm"
                  className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Exam Date
                </label>
                <input
                  type="date"
                  required
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3 text-sm text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Target Hrs
                </label>
                <input
                  type="number"
                  min={1}
                  value={examTargetHours}
                  onChange={(e) => setExamTargetHours(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3 text-sm text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div className="sm:col-span-8">
                <select
                  value={examTopicId === '' ? '' : String(examTopicId)}
                  onChange={(e) =>
                    setExamTopicId(e.target.value ? Number(e.target.value) : '')
                  }
                  aria-label="Link exam to study topic"
                  className="w-full min-h-[40px] rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-white dark:bg-[#13192D] px-3 text-xs text-slate-800 dark:text-slate-100"
                >
                  <option value="">Link topic (optional)</option>
                  {topics?.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <button
                  type="submit"
                  className="w-full min-h-[40px] rounded-xl neon-btn text-xs font-bold"
                >
                  Add Exam
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {exams && exams.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                  No upcoming exams tracked yet.
                </p>
              ) : (
                exams?.map((exam) => {
                  const targetMs = new Date(`${exam.examDate}T12:00:00`).getTime();
                  const todayMs = new Date(`${today}T12:00:00`).getTime();
                  const daysLeft = Math.round(
                    (targetMs - todayMs) / (1000 * 60 * 60 * 24)
                  );
                  const linkedHours = exam.topicId
                    ? ((topicStats.get(exam.topicId)?.minutes ?? 0) / 60).toFixed(1)
                    : '0.0';
                  const readinessPct = Math.min(
                    100,
                    Math.round((Number(linkedHours) / Math.max(1, exam.targetHours)) * 100)
                  );

                  return (
                    <div
                      key={exam.id}
                      className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A]/75 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {exam.title}
                          </div>
                          <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {exam.examDate} ·{' '}
                            <span className="font-bold text-rose-600 dark:text-rose-300">
                              {daysLeft === 0
                                ? 'Today!'
                                : daysLeft === 1
                                ? 'Tomorrow'
                                : daysLeft > 1
                                ? `${daysLeft} days left`
                                : `${Math.abs(daysLeft)}d ago`}
                            </span>
                            {exam.topicId && (
                              <> · {linkedHours}/{exam.targetHours}h studied</>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => exam.id && db.examCountdowns.delete(exam.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-500"
                          aria-label={`Delete exam ${exam.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {exam.topicId && (
                        <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full neon-progress-fill"
                            style={{ width: `${readinessPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function MiniStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="anime-card px-2.5 py-2">
      <div className={`tabular-nums font-mono text-sm font-bold ${accent}`}>
        {value}
      </div>
      <div className="text-[10px] text-slate-500 dark:text-slate-400">
        {label}
      </div>
    </div>
  );
}
