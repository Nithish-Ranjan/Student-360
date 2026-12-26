"use client";

import * as React from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from "lucide-react";
import type { StudentTask, TaskPriority, TaskStatus } from "@/types/database";
import type { FocusSession, ScheduleCategory, ScheduleEntry } from "@/types/phase2";
import { TabsBar } from "@/components/ui/tabs";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { ProgressBar } from "@/components/ui/progress";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/alert";
import {
  CheckmarkDraw,
  CollapsibleDeleteItem,
  SwipeActionRow,
} from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { formatDeadlineUrgency } from "@/utils/deadline";
import { formatShortDate } from "@/utils/cn";

type ProductivityTab = "tasks" | "deadlines" | "schedule" | "focus";

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ProductivityWorkspace({
  initialTasks,
  initialSchedules,
  initialFocusSessions,
  initialTab,
  autoStartFocus,
  migrationWarning,
}: {
  initialTasks: StudentTask[];
  initialSchedules: ScheduleEntry[];
  initialFocusSessions: FocusSession[];
  initialTab?: string;
  autoStartFocus?: boolean;
  migrationWarning: string | null;
}) {
  const toast = useToast();
  const [collapsingTaskIds, setCollapsingTaskIds] = React.useState<Set<string>>(new Set());
  const startTab: ProductivityTab =
    initialTab === "deadlines" || initialTab === "schedule" || initialTab === "focus"
      ? initialTab
      : "tasks";
  const [tab, setTab] = React.useState<ProductivityTab>(startTab);
  const [tasks, setTasks] = React.useState<StudentTask[]>(initialTasks);
  const [schedules, setSchedules] = React.useState<ScheduleEntry[]>(initialSchedules);
  const [sessions, setSessions] = React.useState<FocusSession[]>(initialFocusSessions);
  const [notice, setNotice] = React.useState<{ variant: "success" | "danger"; text: string } | null>(null);

  // Task filters
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [priorityFilter, setPriorityFilter] = React.useState("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [sortBy, setSortBy] = React.useState<"created" | "due">("due");

  // Task modal
  const [taskModal, setTaskModal] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<StudentTask | null>(null);
  const [deleteTaskTarget, setDeleteTaskTarget] = React.useState<StudentTask | null>(null);
  const [tTitle, setTTitle] = React.useState("");
  const [tDesc, setTDesc] = React.useState("");
  const [tDue, setTDue] = React.useState("");
  const [tPriority, setTPriority] = React.useState<TaskPriority>("medium");
  const [tCategory, setTCategory] = React.useState("general");
  const [tIsDeadline, setTIsDeadline] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Schedule modal & view
  const [scheduleView, setScheduleView] = React.useState<"daily" | "weekly">("weekly");
  const [selectedDate, setSelectedDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [schedModal, setSchedModal] = React.useState(false);
  const [sTitle, setSTitle] = React.useState("");
  const [sCat, setSCat] = React.useState<ScheduleCategory>("study");
  const [sDate, setSDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [sStart, setSStart] = React.useState("09:00");
  const [sEnd, setSEnd] = React.useState("10:30");
  const [sLocation, setSLocation] = React.useState("");
  const [sNotes, setSNotes] = React.useState("");

  // Focus timer (strictly honest: tracks elapsed time while browser tab is active)
  const [focusTitle, setFocusTitle] = React.useState("Focused study session");
  const [plannedMinutes, setPlannedMinutes] = React.useState(25);
  const [focusTaskId, setFocusTaskId] = React.useState("");
  const [timerState, setTimerState] = React.useState<"idle" | "running" | "paused">("idle");
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const sessionStartIsoRef = React.useRef<string | null>(null);
  const tickRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (autoStartFocus && timerState === "idle") {
      sessionStartIsoRef.current = new Date().toISOString();
      setTimerState("running");
    }
  }, [autoStartFocus]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    if (timerState !== "running") {
      if (tickRef.current) window.clearInterval(tickRef.current);
      tickRef.current = null;
      return;
    }
    tickRef.current = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      tickRef.current = null;
    };
  }, [timerState]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const taskCategories = React.useMemo(
    () => Array.from(new Set(tasks.map((t) => t.category ?? "general"))).sort(),
    [tasks]
  );

  const filteredTasks = React.useMemo(() => {
    const list = tasks.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (priorityFilter !== "all" && (t.priority ?? "medium") !== priorityFilter) return false;
      if (categoryFilter !== "all" && (t.category ?? "general") !== categoryFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "due") {
        if (!a.due_date && !b.due_date) return 0;
        if (!a.due_date) return 1;
        if (!b.due_date) return -1;
        return a.due_date.localeCompare(b.due_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [tasks, statusFilter, priorityFilter, categoryFilter, sortBy]);

  const overdueTasks = tasks.filter(
    (t) => t.status !== "completed" && t.due_date && t.due_date < todayIso
  );
  const upcomingDeadlines = tasks
    .filter((t) => t.status !== "completed" && t.due_date && t.due_date >= todayIso)
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));

  const totalFocusMinutes = Math.round(
    sessions
      .filter((s) => s.status === "completed")
      .reduce((sum, s) => sum + s.actual_seconds, 0) / 60
  );

  const visibleSchedules = React.useMemo(() => {
    if (scheduleView === "daily") {
      return schedules.filter((s) => s.entry_date === selectedDate);
    }
    const base = new Date(`${selectedDate}T00:00:00`);
    const end = new Date(base);
    end.setDate(base.getDate() + 6);
    const startIso = selectedDate;
    const endIso = end.toISOString().slice(0, 10);
    return schedules.filter((s) => s.entry_date >= startIso && s.entry_date <= endIso);
  }, [schedules, scheduleView, selectedDate]);

  function openNewTask() {
    setEditingTask(null);
    setTTitle("");
    setTDesc("");
    setTDue("");
    setTPriority("medium");
    setTCategory("general");
    setTIsDeadline(false);
    setTaskModal(true);
  }

  function openEditTask(t: StudentTask) {
    setEditingTask(t);
    setTTitle(t.title);
    setTDesc(t.description ?? "");
    setTDue(t.due_date ?? "");
    setTPriority(t.priority ?? "medium");
    setTCategory(t.category ?? "general");
    setTIsDeadline(Boolean(t.is_deadline));
    setTaskModal(true);
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const payload = {
        title: tTitle,
        description: tDesc || null,
        due_date: tDue || null,
        priority: tPriority,
        category: tCategory.trim() || "general",
        is_deadline: tIsDeadline,
      };
      const url = editingTask ? `/api/tasks/${editingTask.id}` : "/api/tasks";
      const method = editingTask ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { task?: StudentTask; error?: string };
      if (!res.ok || !json.task) {
        setNotice({ variant: "danger", text: json.error ?? "Could not save task." });
        return;
      }
      if (editingTask) {
        setTasks((prev) => prev.map((x) => (x.id === editingTask.id ? json.task! : x)));
      } else {
        setTasks((prev) => [json.task!, ...prev]);
      }
      setTaskModal(false);
      setNotice({ variant: "success", text: `Task "${json.task.title}" saved and verified.` });
      toast.push({ variant: "success", title: "Task saved", description: json.task.title });
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(task: StudentTask, status: TaskStatus) {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = (await res.json().catch(() => ({}))) as { task?: StudentTask };
    if (res.ok && json.task) {
      setTasks((prev) => prev.map((x) => (x.id === task.id ? json.task! : x)));
    }
  }

  async function handleDeleteTask() {
    if (!deleteTaskTarget) return;
    const targetId = deleteTaskTarget.id;
    const targetTitle = deleteTaskTarget.title;
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${targetId}`, { method: "DELETE" });
      if (!res.ok) {
        toast.push({ variant: "error", title: "Delete failed", description: `Could not remove "${targetTitle}".` });
        return;
      }
      setDeleteTaskTarget(null);
      // Animate collapse STRICTLY after server confirms deletion
      setCollapsingTaskIds((prev) => new Set(prev).add(targetId));
      window.setTimeout(() => {
        setTasks((prev) => prev.filter((x) => x.id !== targetId));
        setCollapsingTaskIds((prev) => {
          const next = new Set(prev);
          next.delete(targetId);
          return next;
        });
      }, 260);
      toast.push({ variant: "success", title: "Task deleted", description: targetTitle });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateSchedule(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: sTitle,
          category: sCat,
          entry_date: sDate,
          start_time: sStart,
          end_time: sEnd,
          location: sLocation || null,
          notes: sNotes || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        entry?: ScheduleEntry;
        error?: string;
      };
      if (!res.ok || !json.entry) {
        setNotice({ variant: "danger", text: json.error ?? "Could not add schedule slot." });
        return;
      }
      setSchedules((prev) =>
        [...prev, json.entry!].sort((a, b) =>
          `${a.entry_date} ${a.start_time}`.localeCompare(`${b.entry_date} ${b.start_time}`)
        )
      );
      setSTitle("");
      setSLocation("");
      setSNotes("");
      setSchedModal(false);
      setNotice({ variant: "success", text: `Added "${json.entry.title}" to your schedule.` });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSchedule(id: string) {
    const res = await fetch(`/api/schedules/${id}`, { method: "DELETE" });
    if (res.ok) setSchedules((prev) => prev.filter((s) => s.id !== id));
  }

  // Focus timer controls
  function startFocus() {
    if (!sessionStartIsoRef.current) {
      sessionStartIsoRef.current = new Date().toISOString();
    }
    setTimerState("running");
  }

  function pauseFocus() {
    setTimerState("paused");
  }

  function resetFocus() {
    setTimerState("idle");
    setElapsedSeconds(0);
    sessionStartIsoRef.current = null;
  }

  async function completeFocus() {
    if (elapsedSeconds < 1) {
      setNotice({ variant: "danger", text: "Start the timer before recording a completed focus session." });
      return;
    }
    setBusy(true);
    setTimerState("idle");
    try {
      const res = await fetch("/api/focus-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: focusTitle.trim() || "Focused work session",
          planned_minutes: plannedMinutes,
          actual_seconds: elapsedSeconds,
          task_id: focusTaskId || null,
          status: "completed",
          started_at: sessionStartIsoRef.current ?? new Date().toISOString(),
          ended_at: new Date().toISOString(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        session?: FocusSession;
        error?: string;
      };
      if (!res.ok || !json.session) {
        setNotice({ variant: "danger", text: json.error ?? "Could not save focus session." });
        return;
      }
      setSessions((prev) => [json.session!, ...prev]);
      setElapsedSeconds(0);
      sessionStartIsoRef.current = null;
      setNotice({
        variant: "success",
        text: `Recorded ${formatClock(json.session.actual_seconds)} of focused work in Supabase.`,
      });
    } finally {
      setBusy(false);
    }
  }

  const plannedTotalSec = plannedMinutes * 60;
  const remainingSec = Math.max(0, plannedTotalSec - elapsedSeconds);
  const progressPct = plannedTotalSec > 0 ? Math.min(100, (elapsedSeconds / plannedTotalSec) * 100) : 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
            Phase 2 · Execution &amp; Time
          </p>
          <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
            Productivity
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage tasks, deadlines, conflict-checked schedules, and real focused work sessions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setSchedModal(true)}>
            <CalendarDays className="h-4 w-4" /> Add schedule
          </Button>
          <Button size="sm" onClick={openNewTask}>
            <Plus className="h-4 w-4" /> New task
          </Button>
        </div>
      </header>

      {migrationWarning && (
        <Alert variant="warning" title="Database migration required">
          {migrationWarning}
        </Alert>
      )}
      {notice && <Alert variant={notice.variant}>{notice.text}</Alert>}

      <TabsBar
        active={tab}
        onChange={setTab}
        tabs={[
          { value: "tasks", label: "Tasks", icon: <CheckSquare className="h-4 w-4" />, badge: tasks.filter((t) => t.status !== "completed").length },
          { value: "deadlines", label: "Deadlines", icon: <AlertTriangle className="h-4 w-4" />, badge: overdueTasks.length + upcomingDeadlines.length },
          { value: "schedule", label: "Schedule", icon: <CalendarDays className="h-4 w-4" />, badge: schedules.length },
          { value: "focus", label: "Focus Timer", icon: <Timer className="h-4 w-4" />, badge: `${totalFocusMinutes}m` },
        ]}
      />

      {/* TASKS TAB */}
      {tab === "tasks" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </Select>
              <Select label="Priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                <option value="all">All priorities</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
              <Select label="Category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="all">All categories</option>
                {taskCategories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
              <Select label="Sort by" value={sortBy} onChange={(e) => setSortBy(e.target.value as "created" | "due")}>
                <option value="due">Due date</option>
                <option value="created">Recently added</option>
              </Select>
            </CardContent>
          </Card>

          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={<CheckSquare className="h-5 w-5" />}
              title="No matching tasks"
              description="Create a task here or ask JARVIS by voice to add one directly to Supabase."
              action={<Button size="sm" onClick={openNewTask}><Plus className="h-4 w-4" /> Create task</Button>}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredTasks.map((t) => {
                const urgency = t.status !== "completed" ? formatDeadlineUrgency(t.due_date) : null;
                const isOverdue = urgency?.tone === "danger";
                const isCollapsing = collapsingTaskIds.has(t.id);
                const priorityVariant =
                  t.priority === "high" ? "danger" : t.priority === "low" ? "neutral" : "gold";
                return (
                  <CollapsibleDeleteItem key={t.id} collapsing={isCollapsing}>
                    <Card className={isOverdue ? "border-danger-border" : undefined}>
                      <CardContent className="p-4">
                        <SwipeActionRow
                          actions={
                            <>
                              <select
                                value={t.status}
                                onChange={(e) => void handleStatusChange(t, e.target.value as TaskStatus)}
                                aria-label={`Status for ${t.title}`}
                                className="h-8 rounded-[var(--radius-sm)] border border-border bg-surface-elevated px-2 text-xs text-ink"
                              >
                                <option value="pending">Pending</option>
                                <option value="in_progress">In Progress</option>
                                <option value="completed">Completed</option>
                              </select>
                              <Button variant="outline" size="sm" onClick={() => openEditTask(t)}>Edit</Button>
                              <button
                                type="button"
                                onClick={() => setDeleteTaskTarget(t)}
                                className="p-1.5 text-ink-subtle hover:text-danger cursor-pointer"
                                aria-label={`Delete ${t.title}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          }
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() =>
                                void handleStatusChange(
                                  t,
                                  t.status === "completed" ? "pending" : "completed"
                                )
                              }
                              className="mt-0.5 cursor-pointer shrink-0"
                              aria-label={`Toggle ${t.title} completed`}
                            >
                              {t.status === "completed" ? (
                                <CheckmarkDraw size={20} />
                              ) : (
                                <CheckCircle2 className="h-5 w-5 text-border-strong hover:text-emerald transition-colors" />
                              )}
                            </button>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className={`text-sm font-semibold ${t.status === "completed" ? "line-through text-ink-muted" : "text-ink"}`}>
                                  {t.title}
                                </p>
                                <Badge variant={priorityVariant} className="capitalize">
                                  {t.priority ?? "medium"}
                                </Badge>
                                {t.category && <Badge variant="neutral">{t.category}</Badge>}
                                {t.is_deadline && <Badge variant="warning">Deadline</Badge>}
                                {urgency && urgency.tone !== "neutral" && (
                                  <Badge variant={urgency.tone === "danger" ? "danger" : "warning"}>
                                    {urgency.text}
                                  </Badge>
                                )}
                              </div>
                              {t.description && (
                                <p className="text-xs text-ink-secondary">{t.description}</p>
                              )}
                              <p className="text-xs text-ink-muted">
                                {urgency ? urgency.text : t.due_date ? `Due ${t.due_date}` : "No due date"} · Added {formatShortDate(t.created_at)}
                              </p>
                            </div>
                          </div>
                        </SwipeActionRow>
                      </CardContent>
                    </Card>
                  </CollapsibleDeleteItem>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* DEADLINES TAB */}
      {tab === "deadlines" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className={overdueTasks.length > 0 ? "border-danger-border" : undefined}>
            <CardHeader>
              <div>
                <CardTitle>Overdue ({overdueTasks.length})</CardTitle>
                <CardDescription>Incomplete tasks past their due date.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {overdueTasks.length === 0 ? (
                <p className="text-sm text-success">You are all caught up — no overdue tasks.</p>
              ) : (
                <ul className="space-y-2.5">
                  {overdueTasks.map((t) => (
                    <li key={t.id} className="rounded-[var(--radius-md)] border border-danger-border bg-danger-soft/40 p-3 flex justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-ink">{t.title}</p>
                        <p className="text-xs text-danger">Due {t.due_date}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => void handleStatusChange(t, "completed")}>
                        Mark done
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Upcoming Deadlines ({upcomingDeadlines.length})</CardTitle>
                <CardDescription>Sorted soonest first.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {upcomingDeadlines.length === 0 ? (
                <p className="text-sm text-ink-muted">No upcoming dated tasks scheduled.</p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {upcomingDeadlines.map((t) => (
                    <li key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-ink">{t.title}</p>
                        <p className="text-xs text-ink-muted">{t.category ?? "general"} · {t.due_date}</p>
                      </div>
                      <Badge variant={t.priority === "high" ? "danger" : "gold"} className="capitalize">
                        {t.priority ?? "medium"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* SCHEDULE TAB */}
      {tab === "schedule" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-48">
                  <Input
                    label="Starting date"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                  />
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant={scheduleView === "daily" ? "primary" : "outline"}
                    onClick={() => setScheduleView("daily")}
                  >
                    Daily
                  </Button>
                  <Button
                    size="sm"
                    variant={scheduleView === "weekly" ? "primary" : "outline"}
                    onClick={() => setScheduleView("weekly")}
                  >
                    7-Day View
                  </Button>
                </div>
              </div>
              <Button size="sm" onClick={() => { setSDate(selectedDate); setSchedModal(true); }}>
                <Plus className="h-4 w-4" /> Add session
              </Button>
            </CardContent>
          </Card>

          {visibleSchedules.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title="No scheduled sessions"
              description="Plan study sessions, classes, and project blocks. Overlapping or duplicate entries are automatically prevented."
            />
          ) : (
            <div className="space-y-2.5">
              {visibleSchedules.map((s) => (
                <Card key={s.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-emerald-soft border border-emerald-border text-emerald">
                        <Clock className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-ink">{s.title}</p>
                          <Badge variant="emerald" className="capitalize">{s.category}</Badge>
                        </div>
                        <p className="text-xs text-ink-muted">
                          {s.entry_date} · {String(s.start_time).slice(0, 5)} – {String(s.end_time).slice(0, 5)}
                          {s.location ? ` · ${s.location}` : ""}
                        </p>
                        {s.notes && <p className="text-xs text-ink-secondary mt-1">{s.notes}</p>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSchedule(s.id)}
                      className="p-1.5 text-ink-subtle hover:text-danger cursor-pointer"
                      aria-label={`Delete ${s.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* FOCUS TIMER TAB */}
      {tab === "focus" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Focused Work Timer</CardTitle>
                <CardDescription>
                  Tracks real elapsed time while this browser tab remains open (background tracking when closed is not claimed).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-[var(--radius-lg)] bg-canvas-subtle border border-border p-6 text-center space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
                  {timerState === "running"
                    ? "Session Active"
                    : timerState === "paused"
                    ? "Paused"
                    : "Ready"}
                </p>
                <p className="font-display text-6xl font-medium tracking-[-0.03em] text-ink tabular-nums">
                  {formatClock(remainingSec)}
                </p>
                <p className="text-xs text-ink-muted">
                  Actual elapsed: <strong className="text-ink">{formatClock(elapsedSeconds)}</strong> · Target: {plannedMinutes} min
                </p>
                <ProgressBar value={progressPct} height="sm" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <Input
                    label="Focus topic"
                    value={focusTitle}
                    onChange={(e) => setFocusTitle(e.target.value)}
                    disabled={timerState === "running"}
                  />
                </div>
                <Select
                  label="Target duration"
                  value={String(plannedMinutes)}
                  onChange={(e) => setPlannedMinutes(Number(e.target.value))}
                  disabled={timerState !== "idle"}
                >
                  {[15, 25, 45, 60, 90].map((m) => (
                    <option key={m} value={String(m)}>{m} min</option>
                  ))}
                </Select>
              </div>

              {tasks.filter((t) => t.status !== "completed").length > 0 && (
                <Select
                  label="Link to task (optional)"
                  value={focusTaskId}
                  onChange={(e) => setFocusTaskId(e.target.value)}
                  disabled={timerState !== "idle"}
                >
                  <option value="">No linked task</option>
                  {tasks
                    .filter((t) => t.status !== "completed")
                    .map((t) => (
                      <option key={t.id} value={t.id}>{t.title}</option>
                    ))}
                </Select>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {timerState !== "running" ? (
                  <Button onClick={startFocus}>
                    <Play className="h-4 w-4" />
                    {timerState === "paused" ? "Resume" : "Start focus session"}
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={pauseFocus}>
                    <Pause className="h-4 w-4" />
                    Pause
                  </Button>
                )}
                <Button
                  variant="gold"
                  disabled={elapsedSeconds < 1}
                  loading={busy}
                  onClick={() => void completeFocus()}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Finish &amp; save
                </Button>
                <Button variant="outline" onClick={resetFocus} disabled={timerState === "idle" && elapsedSeconds === 0}>
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Focus History</CardTitle>
                <CardDescription>
                  Total recorded: {totalFocusMinutes} min across {sessions.length} sessions
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <p className="text-sm text-ink-muted">
                  Complete your first focus session to start building real productivity history.
                </p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {sessions.slice(0, 12).map((s) => (
                    <li key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">{s.title}</p>
                        <p className="text-ink-muted">{formatShortDate(s.started_at)}</p>
                      </div>
                      <Badge variant="emerald">{formatClock(s.actual_seconds)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Task Modal */}
      <Modal
        open={taskModal}
        onClose={() => setTaskModal(false)}
        title={editingTask ? "Edit task" : "Create task"}
      >
        <form onSubmit={handleSaveTask} className="space-y-3">
          <Input label="Title" value={tTitle} onChange={(e) => setTTitle(e.target.value)} required />
          <Textarea label="Description (optional)" className="min-h-[76px]" value={tDesc} onChange={(e) => setTDesc(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Due date" type="date" value={tDue} onChange={(e) => setTDue(e.target.value)} />
            <Select label="Priority" value={tPriority} onChange={(e) => setTPriority(e.target.value as TaskPriority)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>
          </div>
          <Input label="Category" value={tCategory} onChange={(e) => setTCategory(e.target.value)} placeholder="academics, career, project, personal" />
          <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer pt-1">
            <input type="checkbox" checked={tIsDeadline} onChange={(e) => setTIsDeadline(e.target.checked)} className="h-4 w-4 accent-emerald" />
            Highlight as an important deadline
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
            <Button variant="outline" size="sm" onClick={() => setTaskModal(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>{editingTask ? "Save changes" : "Create task"}</Button>
          </div>
        </form>
      </Modal>

      {/* Schedule Modal */}
      <Modal open={schedModal} onClose={() => setSchedModal(false)} title="Add schedule entry">
        <form onSubmit={handleCreateSchedule} className="space-y-3">
          <Input label="Title" value={sTitle} onChange={(e) => setSTitle(e.target.value)} required placeholder="e.g. Algorithms revision" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Date" type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} required />
            <Select label="Category" value={sCat} onChange={(e) => setSCat(e.target.value as ScheduleCategory)}>
              <option value="study">Study</option>
              <option value="class">Class</option>
              <option value="project">Project</option>
              <option value="career">Career</option>
              <option value="personal">Personal</option>
              <option value="deadline">Deadline</option>
            </Select>
            <Input label="Start time" type="time" value={sStart} onChange={(e) => setSStart(e.target.value)} required />
            <Input label="End time" type="time" value={sEnd} onChange={(e) => setSEnd(e.target.value)} required />
          </div>
          <Input label="Location (optional)" value={sLocation} onChange={(e) => setSLocation(e.target.value)} />
          <Textarea label="Notes (optional)" className="min-h-[70px]" value={sNotes} onChange={(e) => setSNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
            <Button variant="outline" size="sm" onClick={() => setSchedModal(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save session</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTaskTarget)}
        title="Delete task?"
        description={`This permanently removes "${deleteTaskTarget?.title ?? ""}" from Supabase.`}
        confirmLabel="Delete task"
        loading={busy}
        onConfirm={handleDeleteTask}
        onCancel={() => setDeleteTaskTarget(null)}
      />
    </div>
  );
}
