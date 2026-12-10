import { api } from "./api/client";
import { endpoints } from "./api/endpoints";

export type WorkflowTrigger = "task.created" | "task.completed" | "task.overdue" | "project.due_soon";
export type WorkflowAction = "notify_owner" | "notify_assignee" | "flag_project";

export interface WorkflowRun {
  id: string;
  triggerEvent: WorkflowTrigger;
  status: "queued" | "running" | "retry" | "succeeded" | "failed" | "cancelled";
  attempts: number;
  maxAttempts: number;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface WorkflowRule {
  id: string;
  name: string;
  triggerEvent: WorkflowTrigger;
  action: WorkflowAction;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  latestRun: Pick<WorkflowRun, "id" | "status" | "attempts" | "error" | "createdAt" | "completedAt"> | null;
}

export const workflowService = {
  async list(orgId: string): Promise<WorkflowRule[]> {
    return (await api.get<WorkflowRule[]>(endpoints.workflows.list(orgId))).data;
  },
  async create(orgId: string, input: { name: string; triggerEvent: WorkflowTrigger; action: WorkflowAction }): Promise<WorkflowRule> {
    return (await api.post<WorkflowRule>(endpoints.workflows.list(orgId), input)).data;
  },
  async update(orgId: string, id: string, input: { name?: string; enabled?: boolean }): Promise<WorkflowRule> {
    return (await api.patch<WorkflowRule>(endpoints.workflows.rule(orgId, id), input)).data;
  },
  async remove(orgId: string, id: string): Promise<void> {
    await api.delete(endpoints.workflows.rule(orgId, id));
  },
  async runs(orgId: string, id: string): Promise<WorkflowRun[]> {
    return (await api.get<WorkflowRun[]>(endpoints.workflows.runs(orgId, id))).data;
  },
};
