"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, File, FileImage, FileText, FolderOpen, Paperclip, Trash2, UploadCloud } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { formatDate } from "@/lib/utils";
import { ContextNotice, EmptyNotice, ModuleIntro, Panel } from "@/features/extended/shared";
import { api } from "@/services/api/client";
import { apiConfig } from "@/services/api/config";
import { projectService } from "@/services/project.service";
import { taskService } from "@/services/task.service";
import { useCtx } from "@/store/session";
import type { ProjectWithStats, Task } from "@/types";

type StoredFile = { id: string; projectId: string | null; taskId: string | null; fileName: string; mimeType: string; byteSize: number; createdAt: string; uploaderName?: string; projectName?: string | null; taskTitle?: string | null };
const bytes = (size: number) => size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;
const allowed = /\.(pdf|docx?|xlsx?|csv|txt|png|jpe?g|gif|webp|zip|pptx?)$/i;

export function FilesView() {
  const ctx = useCtx();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<File | null>(null);
  const [projectId, setProjectId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const connected = !apiConfig.useMock;

  const filesQuery = useQuery({ queryKey: ["stored-files", ctx.orgId], queryFn: async () => (await api.get<StoredFile[]>(`/organizations/${ctx.orgId}/files`)).data, enabled: connected });
  const projectsQuery = useQuery({ queryKey: ["file-projects", ctx.orgId], queryFn: () => projectService.list(ctx, { page: 1, pageSize: 100 }), enabled: connected });
  const tasksQuery = useQuery({ queryKey: ["file-tasks", ctx.orgId, projectId], queryFn: () => taskService.list(ctx, { projectId, page: 1, pageSize: 100 }), enabled: connected && !!projectId });
  const projects = projectsQuery.data?.items ?? [];
  const tasks = tasksQuery.data?.items ?? [];

  const upload = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("Choose a file first.");
      if (!projectId && !taskId) throw new Error("Choose a project or task for this file.");
      if (!allowed.test(selected.name)) throw new Error("This file type is not allowed. Choose a document, spreadsheet, image, presentation or ZIP file.");
      if (selected.size > 25 * 1024 * 1024) throw new Error("Files must be 25 MiB or smaller.");
      const response = await api.post<StoredFile>(`/organizations/${ctx.orgId}/files/upload`, selected, {
        headers: { "Content-Type": selected.type || "application/octet-stream", "x-file-name": encodeURIComponent(selected.name), ...(projectId ? { "x-project-id": projectId } : {}), ...(taskId ? { "x-task-id": taskId } : {}) },
        transformRequest: [(data) => data],
      });
      return response.data;
    },
    onSuccess: async (file) => { setSelected(null); setTaskId(""); setMessage(`${file.fileName} uploaded successfully.`); setError(null); await qc.invalidateQueries({ queryKey: ["stored-files", ctx.orgId] }); },
    onError: (e) => { setError(e instanceof Error ? e.message : "The file could not be uploaded."); setMessage(null); },
  });

  const remove = useMutation({ mutationFn: async (id: string) => api.delete(`/organizations/${ctx.orgId}/files/${id}`), onSuccess: async () => { setMessage("File deleted."); await qc.invalidateQueries({ queryKey: ["stored-files", ctx.orgId] }); }, onError: (e) => setError(e instanceof Error ? e.message : "Could not delete file.") });
  const download = async (item: StoredFile) => {
    try { const { data } = await api.get<{ url: string }>(`/organizations/${ctx.orgId}/files/${item.id}/download`); window.open(data.url, "_blank", "noopener,noreferrer"); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not create a download link."); }
  };
  const rows = useMemo(() => filesQuery.data ?? [], [filesQuery.data]);

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Files & attachments" description="Store shared project documents and task attachments securely in cloud object storage." />
    {!connected && <ContextNotice tone="warning">Switch to connected Express API mode and configure Supabase Storage to upload shared files. Demo mode does not persist files.</ContextNotice>}
    {message && <p role="status" className="rounded-md border border-ok/30 bg-ok/5 px-3 py-2 text-sm text-ink-2">{message}</p>}
    {error && <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
    <Panel title="Upload a file" description="Choose a project, or attach the file to a specific task within that project.">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-ink-2">Project<Select value={projectId} onChange={(e) => { setProjectId(e.target.value); setTaskId(""); }} disabled={!connected || projectsQuery.isLoading}><option value="">Choose a project</option>{projects.map((p: ProjectWithStats) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></label>
        <label className="space-y-1 text-xs font-medium text-ink-2">Task attachment (optional)<Select value={taskId} onChange={(e) => setTaskId(e.target.value)} disabled={!projectId || tasksQuery.isLoading}><option value="">Project file (not linked to a task)</option>{tasks.map((t: Task) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3"><Input type="file" aria-label="Choose file" onChange={(e) => setSelected(e.target.files?.[0] ?? null)} disabled={!connected} className="max-w-full"/><Button onClick={() => { setError(null); upload.mutate(); }} disabled={!connected || !selected || (!projectId && !taskId)} loading={upload.isPending}><UploadCloud className="size-4"/>Upload file</Button></div>
      <p className="mt-2 text-xs text-ink-3">Maximum 25 MiB. Allowed: PDF, Office documents, CSV, text, images and ZIP. Files are private to members with access to the selected project.</p>
    </Panel>
    <Panel title="Stored files" description={`${rows.length} shared ${rows.length === 1 ? "file" : "files"}`}>
      {filesQuery.isLoading ? <p className="py-6 text-sm text-ink-3">Loading workspace files…</p> : filesQuery.isError ? <ContextNotice tone="warning">Could not load files. Check your API and storage configuration, then refresh.</ContextNotice> : rows.length ? <div className="divide-y divide-line">{rows.map((item) => {
        const isImage = item.mimeType.startsWith("image/");
        const Icon = isImage ? FileImage : item.mimeType.includes("pdf") || item.mimeType.includes("text") ? FileText : File;
        return <div key={item.id} className="flex flex-wrap items-center gap-3 py-3"><span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-2 text-ink-2"><Icon className="size-4"/></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{item.fileName}</p><p className="mt-0.5 text-xs text-ink-3">{bytes(item.byteSize)} · {item.projectName ?? "Project"}{item.taskTitle ? ` · ${item.taskTitle}` : ""} · {item.uploaderName ?? "Member"} · {formatDate(item.createdAt)}</p></div><Badge>{item.taskId ? "Task attachment" : "Project file"}</Badge><Button size="icon" variant="ghost" aria-label={`Download ${item.fileName}`} onClick={() => void download(item)}><Download className="size-3.5"/></Button><Button size="icon" variant="ghost" aria-label={`Delete ${item.fileName}`} disabled={remove.isPending} onClick={() => { if (window.confirm(`Delete ${item.fileName} for everyone in this workspace?`)) remove.mutate(item.id); }}><Trash2 className="size-3.5"/></Button></div>;
      })}</div> : <EmptyNotice title="No files uploaded" detail="Upload a project document or attach a file to a task. Workspace members with access can download it." icon={FolderOpen} action={<span className="flex items-center gap-1 text-xs text-ink-3"><Paperclip className="size-3.5"/> Files are stored privately</span>}/>}
    </Panel>
    <Card className="p-4"><p className="text-xs text-ink-3">Storage architecture: Supabase Storage holds file bytes; PostgreSQL stores metadata and project/task relationships. Download links are short-lived and generated only after workspace authorization.</p></Card>
  </div>;
}
