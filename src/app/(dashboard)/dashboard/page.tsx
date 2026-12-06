"use client";

import { PageHeader } from "@/components/layout/page-header";
import { AuditorDashboard, ManagerDashboard, MemberDashboard, OwnerDashboard, PlatformDashboard } from "@/features/dashboard/dashboards";
import { ROLE_LABELS } from "@/lib/constants";
import { useSession } from "@/store/session";

export default function DashboardPage() {
  const { role, actor } = useSession();
  if (!role) return null;
  return (
    <>
      <PageHeader title="Overview" description={`${ROLE_LABELS[role]} view · signed in as ${actor?.name}`} />
      {role === "platform_admin" && <PlatformDashboard />}
      {role === "org_owner" && <OwnerDashboard />}
      {role === "project_manager" && <ManagerDashboard />}
      {role === "team_member" && <MemberDashboard />}
      {role === "auditor" && <AuditorDashboard />}
    </>
  );
}
