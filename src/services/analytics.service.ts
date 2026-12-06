import { api } from "./api/client";
import { endpoints } from "./api/endpoints";

/** Analytics data is requested from Express; Express verifies the user and calls FastAPI with its private service token. */
export interface AnalyticsSummary {
  completionRate: number;
  overdue: number;
  cycleTimeDays: number | null;
  medianCycleTimeDays: number | null;
  totalTasks: number;
  completedTasks: number;
}

export interface WorkloadMetric {
  total: number;
  completed: number;
  overdue: number;
  high_priority_open: number;
  completion_rate: number;
}

export interface WorkloadAnalytics {
  organization_id: string;
  workload: Record<string, WorkloadMetric>;
  unassigned_tasks: number;
  total_tasks: number;
}

export interface CycleTimeAnalytics {
  organization_id: string;
  project_id: string | null;
  completed_tasks: number;
  average_cycle_time_days: number | null;
  median_cycle_time_days: number | null;
}

export interface DeliveryAnalytics {
  organization_id: string;
  project_id: string | null;
  total_tasks: number;
  completed_tasks: number;
  open_tasks: number;
  overdue_tasks: number;
  completion_rate: number;
  on_time_completion_rate: number | null;
}

export interface ProjectHealthAnalytics {
  organization_id: string;
  project_id: string;
  health: "healthy" | "at_risk";
  metrics: {
    total_tasks: number;
    completed_tasks: number;
    open_tasks: number;
    overdue_tasks: number;
    high_priority_open_tasks: number;
    completion_rate: number;
    on_time_completion_rate: number | null;
    average_cycle_time_days: number | null;
    median_cycle_time_days: number | null;
  };
}

export const analyticsService = {
  async summary(orgId: string): Promise<AnalyticsSummary> {
    return (await api.get<AnalyticsSummary>(endpoints.analytics.summary(orgId))).data;
  },
  async workload(orgId: string): Promise<WorkloadAnalytics> {
    return (await api.get<WorkloadAnalytics>(endpoints.analytics.workload(orgId))).data;
  },
  async cycleTime(orgId: string): Promise<CycleTimeAnalytics> {
    return (await api.get<CycleTimeAnalytics>(endpoints.analytics.cycleTime(orgId))).data;
  },
  async delivery(orgId: string): Promise<DeliveryAnalytics> {
    return (await api.get<DeliveryAnalytics>(endpoints.analytics.delivery(orgId))).data;
  },
  async projectHealth(orgId: string, projectId: string): Promise<ProjectHealthAnalytics> {
    return (await api.get<ProjectHealthAnalytics>(endpoints.analytics.projectHealth(orgId, projectId))).data;
  },
};
