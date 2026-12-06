"use client";

import {
  closestCorners, DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useState } from "react";
import { STATUS_LABEL, TASK_STATUSES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Task, TaskStatus } from "@/types";
import { groupByStatus } from "./board-utils";
import { TaskCard, type Person } from "./task-card";

interface BoardProps {
  tasks: Task[];
  people: Map<string, Person>;
  canMove: (t: Task) => boolean;
  onMove: (task: Task, status: TaskStatus, index: number) => void;
  onOpen: (id: string) => void;
  /** With filters on, the visible column is a subset, so exact indexes are meaningless: only cross-column drops are accepted. */
  filtersActive: boolean;
}

function SortableCard({ task, assignee, movable, onOpen }: { task: Task; assignee?: Person; movable: boolean; onOpen: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, disabled: !movable });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("list-none", isDragging && "opacity-40")}>
      <div
        {...attributes} {...listeners} role="button" tabIndex={0}
        aria-label={`${task.key} ${task.title}. ${movable ? "Press Space to pick up and move, Enter to open." : "Press Enter to open."}`}
        aria-roledescription={movable ? "draggable task" : undefined}
        onClick={() => onOpen(task.id)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onOpen(task.id); } else listeners?.onKeyDown?.(e); }}
        className={cn("rounded-md", movable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}
      >
        <TaskCard task={task} assignee={assignee} className="hover:border-ink-3/50" />
      </div>
    </li>
  );
}

function Column({ status, tasks, people, canMove, onOpen }: { status: TaskStatus; tasks: Task[]; people: Map<string, Person>; canMove: (t: Task) => boolean; onOpen: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status}` });
  return (
    <section aria-label={`${STATUS_LABEL[status]}, ${tasks.length} tasks`} className="flex w-72 shrink-0 flex-col rounded-lg bg-surface-2/70 sm:w-[17.5rem]">
      <header className="flex items-center justify-between px-3 py-2.5">
        <h3 className="text-[13px] font-semibold">{STATUS_LABEL[status]}</h3>
        <span className="rounded bg-surface px-1.5 text-xs text-ink-2">{tasks.length}</span>
      </header>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className={cn("flex min-h-24 flex-1 flex-col gap-2 rounded-b-lg px-2 pb-2 transition-colors", isOver && "bg-accent-soft/60")}>
          {tasks.map((t) => <SortableCard key={t.id} task={t} assignee={t.assigneeId ? people.get(t.assigneeId) : undefined} movable={canMove(t)} onOpen={onOpen} />)}
          {!tasks.length && <li className="list-none rounded-md border border-dashed border-line px-3 py-6 text-center text-xs text-ink-3">No tasks</li>}
        </ul>
      </SortableContext>
    </section>
  );
}

export function KanbanBoard({ tasks, people, canMove, onMove, onOpen, filtersActive }: BoardProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] } }),
  );
  const columns = groupByStatus(tasks);
  const active = tasks.find((t) => t.id === activeId);

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    setActiveId(null);
    const task = tasks.find((t) => t.id === a.id);
    if (!over || !task) return;
    const overId = String(over.id);
    let status: TaskStatus;
    let index: number;
    if (overId.startsWith("col:")) {
      status = overId.slice(4) as TaskStatus;
      index = columns[status].filter((t) => t.id !== task.id).length;
    } else {
      const target = tasks.find((t) => t.id === overId);
      if (!target) return;
      status = target.status;
      index = columns[status].findIndex((t) => t.id === overId);
    }
    if (status === task.status) {
      if (filtersActive || columns[status].findIndex((t) => t.id === task.id) === index) return;
    } else if (filtersActive) index = 9999;
    onMove(task, status, index);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}
      accessibility={{ announcements: {
        onDragStart: ({ active: a }) => `Picked up ${tasks.find((t) => t.id === a.id)?.key ?? "task"}.`,
        onDragOver: ({ over }) => (over ? `Over ${over.id.toString().startsWith("col:") ? STATUS_LABEL[over.id.toString().slice(4) as TaskStatus] : "another task"}.` : undefined),
        onDragEnd: ({ over }) => (over ? "Dropped task." : "Drop cancelled."),
        onDragCancel: () => "Move cancelled.",
      } }}>
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6">
        {TASK_STATUSES.map((s) => <Column key={s.value} status={s.value} tasks={columns[s.value]} people={people} canMove={canMove} onOpen={onOpen} />)}
      </div>
      <DragOverlay>{active ? <TaskCard task={active} assignee={active.assigneeId ? people.get(active.assigneeId) : undefined} className="rotate-1 shadow-pop" /> : null}</DragOverlay>
    </DndContext>
  );
}
