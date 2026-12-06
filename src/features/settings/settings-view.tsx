"use client";

import { useState } from "react";
import { Bell, CalendarDays, Cloud, Mail, Moon, Palette, Shield, Sun, UserRound, Webhook } from "lucide-react";
import { useToast } from "@/components/feedback/toast";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { useTheme } from "@/hooks/use-theme";
import { ROLE_LABELS } from "@/lib/constants";
import { useSession } from "@/store/session";
import { ContextNotice, ModuleIntro, Panel, usePersistedState } from "@/features/extended/shared";

type Preferences = { taskAssignments: boolean; mentions: boolean; dueDateReminders: boolean; weeklyDigest: boolean; compactTables: boolean };
const DEFAULTS: Preferences = { taskAssignments: true, mentions: true, dueDateReminders: true, weeklyDigest: false, compactTables: false };
const integrations = [
  { name: "Email delivery", detail: "Invitation and notification email provider", status: "Not configured", icon: Mail },
  { name: "Object storage", detail: "Shared project files and attachments", status: "Not connected", icon: Cloud },
  { name: "Calendar sync", detail: "External calendar event synchronization", status: "Sandbox", icon: CalendarDays },
  { name: "Webhooks", detail: "Outgoing event notifications for connected systems", status: "Not configured", icon: Webhook },
];

export function SettingsView() {
  const { actor, role, orgId } = useSession();
  const { theme, toggle } = useTheme();
  const toast = useToast();
  const [prefs, setPrefs, ready] = usePersistedState<Preferences>(`worksphere.preferences.${orgId}`, DEFAULTS);
  const [active, setActive] = useState("preferences");
  const sections = [{ id: "preferences", label: "Preferences", icon: Palette }, { id: "notifications", label: "Notifications", icon: Bell }, { id: "security", label: "Security", icon: Shield }, { id: "integrations", label: "Integrations", icon: Webhook }];
  const togglePref = (key: keyof Preferences) => setPrefs((current) => ({ ...current, [key]: !current[key] }));

  return <div className="space-y-5 pop-in">
    <ModuleIntro title="Settings" description="Manage your personal workspace experience and review connected services." />
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <Card className="h-fit p-2"><nav aria-label="Settings sections" className="space-y-1">{sections.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setActive(id)} aria-current={active === id ? "page" : undefined} className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${active === id ? "bg-accent-soft font-medium text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink"}`}><Icon className="size-4" />{label}</button>)}</nav></Card>
      <div className="space-y-4">
        {active === "preferences" && <>
          <Panel title="Profile" description="Identity details provided by your signed-in account"><div className="flex flex-wrap items-center gap-3"><Avatar name={actor?.name ?? "User"} hue={actor?.hue ?? 220} size={44} /><div className="min-w-0 flex-1"><p className="font-semibold">{actor?.name}</p><p className="text-xs text-ink-3">{actor?.email}</p></div><Badge tone="accent">{role ? ROLE_LABELS[role] : "Member"}</Badge></div><p className="mt-3 text-xs text-ink-3">Profile editing is not exposed by the current account API. These details are read-only here.</p></Panel>
          <Panel title="Appearance" description="Choose how WorkSphere looks on this device"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-md bg-surface-2">{theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}</span><div><p className="text-sm font-medium">{theme === "dark" ? "Dark appearance" : "Light appearance"}</p><p className="text-xs text-ink-3">Stored locally in this browser</p></div></div><Button variant="secondary" size="sm" onClick={toggle}>{theme === "dark" ? "Switch to light" : "Switch to dark"}</Button></div></Panel>
          <Panel title="Workspace preferences" description="Personal display options"><SettingToggle label="Compact tables" detail="Use tighter row spacing in dense data tables." checked={prefs.compactTables} disabled={!ready} onChange={() => togglePref("compactTables")} /><p className="mt-2 text-xs text-ink-3">Preference values are stored locally for this workspace. Table density support can be applied across more screens in a later refinement.</p></Panel>
        </>}
        {active === "notifications" && <Panel title="Notification preferences" description="Choose which notification categories you want WorkSphere to highlight"><SettingToggle label="Task assignments" detail="When a task is assigned to you." checked={prefs.taskAssignments} disabled={!ready} onChange={() => togglePref("taskAssignments")} /><SettingToggle label="Mentions and comments" detail="When someone mentions you or replies to your task discussion." checked={prefs.mentions} disabled={!ready} onChange={() => togglePref("mentions")} /><SettingToggle label="Due-date reminders" detail="Reminders for tasks approaching their deadline." checked={prefs.dueDateReminders} disabled={!ready} onChange={() => togglePref("dueDateReminders")} /><SettingToggle label="Weekly digest" detail="A weekly summary of project and task activity." checked={prefs.weeklyDigest} disabled={!ready} onChange={() => togglePref("weeklyDigest")} /><div className="mt-3 border-t border-line pt-3"><Button size="sm" variant="secondary" onClick={() => toast.push({ tone: "info", title: "Preferences saved", description: "These settings are stored locally; the notification delivery service does not consume them yet." })}>Confirm preferences</Button></div></Panel>}
        {active === "security" && <>
          <Panel title="Account security" description="Current session and authentication context"><div className="divide-y divide-line"><InfoRow label="Signed-in account" value={actor?.email ?? "—"} /><InfoRow label="Workspace role" value={role ? ROLE_LABELS[role] : "—"} /><InfoRow label="Workspace ID" value={orgId ?? "—"} /><InfoRow label="Session handling" value="Express access token + refresh cookie" /><InfoRow label="Session management" value="Device/session listing is not exposed by the current API" /></div></Panel>
          <ContextNotice>Keep your account credentials private. The current UI does not expose password changes, multi-factor authentication or session revocation controls.</ContextNotice>
        </>}
        {active === "integrations" && <>
          <Panel title="Connected services" description="Current integration readiness; no external credentials are stored in the browser"><div className="grid gap-3 md:grid-cols-2">{integrations.map(({ name, detail, status, icon: Icon }) => <div key={name} className="rounded-md border border-line p-3"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded bg-surface-2 text-ink-2"><Icon className="size-4" /></span><span className="flex-1 text-sm font-medium">{name}</span><Badge tone={status === "Sandbox" ? "warn" : "neutral"}>{status}</Badge></div><p className="mt-2 text-xs text-ink-3">{detail}</p></div>)}</div></Panel>
          <ContextNotice>Resend email, Supabase object storage and signed inbound webhooks are implemented in the backend. Configure their credentials in the server-side environment; provider secrets are never sent to the browser.</ContextNotice>
        </>}
      </div>
    </div>
  </div>;
}

function SettingToggle({ label, detail, checked, disabled, onChange }: { label: string; detail: string; checked: boolean; disabled: boolean; onChange: () => void }) {
  return <div className="flex items-center gap-3 border-b border-line py-3 last:border-0"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{label}</p><p className="mt-0.5 text-xs text-ink-3">{detail}</p></div><button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onChange} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-accent" : "bg-surface-2"}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} /></button></div>;
}
function InfoRow({ label, value }: { label: string; value: string }) { return <div className="flex flex-wrap justify-between gap-2 py-2.5 text-[13px]"><span className="text-ink-3">{label}</span><span className="max-w-[65%] break-all text-right font-medium">{value}</span></div>; }
