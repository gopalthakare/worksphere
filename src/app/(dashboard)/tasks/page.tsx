"use client";

import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { TasksWorkspace } from "@/features/tasks/tasks-workspace";
import { isReadOnlyRole } from "@/lib/permissions";
import { useSession } from "@/store/session";

export default function TasksPage() {
  const { role } = useSession();
  return (
    <>
      <PageHeader title="My Tasks" description="Board, list and table views over the same tasks. Drag cards between columns to change status." />
      <Suspense fallback={null}>
        <TasksWorkspace key={role} defaultAssignee={role && isReadOnlyRole(role) ? "all" : "me"} />
      </Suspense>
    </>
  );
}
