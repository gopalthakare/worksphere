import type { ActivityEvent, AppNotification, Organization, Priority, Project, ProjectStatus, Subtask, Task, TaskStatus, User } from "@/types";

/** Synthetic demo data. Everything here is invented; dates are relative to the day the store is first created. */
export interface DB {
  version: 1;
  users: User[];
  orgs: Organization[];
  projects: Project[];
  tasks: Task[];
  activity: ActivityEvent[];
  notifications: AppNotification[];
  counters: Record<string, number>;
  passwords: Record<string, string>;
}

export const DB_VERSION = 1 as const;
export const SEEDED_ORG_IDS = ["org_northwind", "org_helio", "org_quarry"];

const U = (id: string, name: string, title: string, role: User["role"], hue: number): User => ({
  id, name, title, role, hue, email: `${name.split(" ")[0]!.toLowerCase().replace(/[^a-z]/g, "")}@worksphere.demo`,
});

export const PERSONA_BY_ROLE: Record<User["role"], string> = {
  platform_admin: "u_priya",
  org_owner: "u_marcus",
  project_manager: "u_elena",
  team_member: "u_dev",
  auditor: "u_sofia",
};

export const DEMO_USERS: User[] = [
  U("u_priya", "Priya Nair", "Platform Operations", "platform_admin", 262),
  U("u_marcus", "Marcus Webb", "Chief Operating Officer", "org_owner", 212),
  U("u_elena", "Elena Rossi", "Senior Project Manager", "project_manager", 24),
  U("u_dev", "Dev Patel", "Backend Engineer", "team_member", 160),
  U("u_sofia", "Sofia Lindqvist", "Internal Auditor", "auditor", 330),
  U("u_aiko", "Aiko Tanaka", "Product Designer", "team_member", 190),
  U("u_tomas", "Tomás Herrera", "Frontend Engineer", "team_member", 40),
  U("u_grace", "Grace Okafor", "QA Engineer", "team_member", 100),
  U("u_liam", "Liam O'Connell", "Data Analyst", "team_member", 290),
  U("u_nadia", "Nadia Rahman", "Product Manager", "project_manager", 8),
  U("u_jonas", "Jonas Weber", "DevOps Engineer", "team_member", 230),
  U("u_mei", "Mei Lin", "Visual Designer", "team_member", 350),
];

type T = [title: string, status: TaskStatus, priority: Priority, assignee: string | null, dueOffsetDays: number | null, label?: string];
interface P {
  name: string; description: string; owner: string; members: string[]; status: ProjectStatus; priority: Priority;
  start: number; due: number; tasks: T[];
}

const NORTHWIND: P[] = [
  {
    name: "Fleet Telemetry Platform", owner: "u_elena", status: "active", priority: "high", start: -60, due: 35,
    description: "Ingest vehicle telemetry from 4,200 trucks and expose live fleet health to dispatchers.",
    members: ["u_elena", "u_dev", "u_tomas", "u_grace", "u_jonas", "u_marcus"],
    tasks: [
      ["Define telemetry event schema v2", "done", "high", "u_dev", -20, "api"],
      ["Set up Kafka ingestion topics", "done", "medium", "u_jonas", -14, "infra"],
      ["Build vehicle health scoring service", "in_progress", "urgent", "u_dev", 0, "backend"],
      ["Dispatcher live map component", "in_progress", "high", "u_tomas", 4, "frontend"],
      ["Load test at 10k msgs/sec", "in_review", "medium", "u_grace", 2, "qa"],
      ["Alert thresholds for engine temperature", "todo", "high", "u_dev", -2, "backend"],
      ["Retention policy for raw telemetry", "backlog", "low", null, 21, "infra"],
      ["Driver app offline buffering", "todo", "medium", "u_tomas", 12, "mobile"],
    ],
  },
  {
    name: "Warehouse Route Optimizer", owner: "u_nadia", status: "active", priority: "medium", start: -30, due: 60,
    description: "Reduce picker travel distance with a slotting and route planning engine for the Rotterdam hub.",
    members: ["u_nadia", "u_dev", "u_liam", "u_aiko", "u_elena"],
    tasks: [
      ["Baseline pick-path analysis", "done", "medium", "u_liam", -9, "analytics"],
      ["Slotting algorithm prototype", "in_progress", "high", "u_dev", 6, "backend"],
      ["Picker handheld UI concepts", "in_review", "medium", "u_aiko", 1, "design"],
      ["Integrate with WMS inventory feed", "todo", "high", "u_dev", 15, "integration"],
      ["Pilot plan for Aisle 12–18", "backlog", "low", "u_nadia", 40],
      ["Safety review of one-way aisles", "todo", "urgent", null, -1, "compliance"],
    ],
  },
  {
    name: "Customer Portal Redesign", owner: "u_elena", status: "planning", priority: "medium", start: 5, due: 90,
    description: "Self-service shipment tracking, invoices and claims for enterprise customers.",
    members: ["u_elena", "u_aiko", "u_tomas", "u_dev"],
    tasks: [
      ["Stakeholder interviews (8 accounts)", "in_progress", "medium", "u_aiko", 3, "research"],
      ["Information architecture draft", "todo", "medium", "u_aiko", 10, "design"],
      ["Auth strategy for customer SSO", "backlog", "high", "u_dev", 25, "security"],
      ["Component library audit", "todo", "low", "u_tomas", 18, "frontend"],
      ["Success metrics and baseline", "backlog", "low", "u_elena", 30],
    ],
  },
  {
    name: "Q4 Compliance Readiness", owner: "u_elena", status: "on_hold", priority: "urgent", start: -45, due: 14,
    description: "Evidence collection and control remediation ahead of the external ISO 27001 surveillance audit.",
    members: ["u_elena", "u_dev", "u_jonas", "u_grace", "u_marcus"],
    tasks: [
      ["Access review for production systems", "in_review", "urgent", "u_jonas", -3, "security"],
      ["Update incident response runbook", "in_progress", "high", "u_elena", 5, "docs"],
      ["Collect backup restore evidence", "todo", "high", "u_dev", 7, "evidence"],
      ["Vendor risk register refresh", "backlog", "medium", null, 12],
      ["Penetration test remediation tracker", "todo", "urgent", "u_grace", -5, "security"],
    ],
  },
];

const HELIO: P[] = [
  {
    name: "Patient Intake Modernisation", owner: "u_elena", status: "active", priority: "high", start: -40, due: 50,
    description: "Replace paper intake forms with a secure digital flow across 12 outpatient clinics.",
    members: ["u_elena", "u_dev", "u_tomas", "u_aiko", "u_grace", "u_marcus"],
    tasks: [
      ["Consent form content review", "done", "high", "u_nadia", -12, "legal"],
      ["Digital form builder MVP", "in_progress", "high", "u_tomas", 5, "frontend"],
      ["FHIR resource mapping for demographics", "in_progress", "urgent", "u_dev", 0, "integration"],
      ["Accessibility audit (WCAG 2.2 AA)", "todo", "medium", "u_grace", 14, "qa"],
      ["Kiosk mode for waiting rooms", "backlog", "low", "u_aiko", 35, "design"],
      ["Encryption at rest verification", "in_review", "high", "u_dev", -1, "security"],
    ],
  },
  {
    name: "Scheduling Insights Dashboard", owner: "u_nadia", status: "active", priority: "medium", start: -20, due: 40,
    description: "Show no-show rates and clinician utilisation to practice managers.",
    members: ["u_nadia", "u_liam", "u_dev", "u_aiko"],
    tasks: [
      ["Define utilisation metrics", "done", "medium", "u_liam", -6, "analytics"],
      ["Aggregate appointment data nightly", "in_progress", "medium", "u_dev", 3, "backend"],
      ["Dashboard wireframes", "in_review", "medium", "u_aiko", 2, "design"],
      ["Privacy review of small-cell suppression", "todo", "high", null, 9, "compliance"],
    ],
  },
  {
    name: "Telehealth Reliability", owner: "u_elena", status: "completed", priority: "low", start: -120, due: -10,
    description: "Reduce dropped video sessions and improve fallback to phone.",
    members: ["u_elena", "u_dev", "u_jonas"],
    tasks: [
      ["Instrument call quality metrics", "done", "medium", "u_dev", -50, "backend"],
      ["TURN server capacity increase", "done", "high", "u_jonas", -35, "infra"],
      ["Phone fallback flow", "done", "medium", "u_dev", -22, "backend"],
    ],
  },
];

const QUARRY: P[] = [
  {
    name: "Brand Refresh 2027", owner: "u_elena", status: "active", priority: "high", start: -25, due: 45,
    description: "New identity system, type and colour palette for a heritage stone supplier.",
    members: ["u_elena", "u_mei", "u_aiko", "u_dev", "u_marcus"],
    tasks: [
      ["Moodboards for three directions", "done", "medium", "u_mei", -10, "design"],
      ["Typeface shortlist and licensing", "in_progress", "medium", "u_aiko", 2, "design"],
      ["Brand guidelines microsite", "todo", "high", "u_dev", 20, "web"],
      ["Signage mockups for quarry entrance", "todo", "low", "u_mei", 16],
      ["Client presentation deck", "in_review", "urgent", "u_elena", 0, "client"],
    ],
  },
  {
    name: "Showroom Booking Tool", owner: "u_elena", status: "planning", priority: "medium", start: 10, due: 70,
    description: "Let architects reserve material sample appointments and track follow-ups.",
    members: ["u_elena", "u_dev", "u_jonas", "u_liam"],
    tasks: [
      ["Calendar availability model", "backlog", "medium", "u_dev", 28, "backend"],
      ["Email reminder templates", "backlog", "low", null, 35],
      ["Hosting and deployment setup", "todo", "medium", "u_jonas", 18, "infra"],
    ],
  },
];

const ORG_DEFS = [
  { id: "org_northwind", name: "Northwind Logistics", slug: "northwind", plan: "Enterprise" as const, prefix: "NW", projects: NORTHWIND, extra: ["u_aiko", "u_tomas", "u_grace", "u_liam", "u_nadia", "u_jonas", "u_mei"] },
  { id: "org_helio", name: "Helio Health Systems", slug: "helio", plan: "Business" as const, prefix: "HH", projects: HELIO, extra: ["u_aiko", "u_tomas", "u_grace", "u_liam", "u_nadia", "u_jonas"] },
  { id: "org_quarry", name: "Quarry Studio", slug: "quarry", plan: "Starter" as const, prefix: "QS", projects: QUARRY, extra: ["u_aiko", "u_mei", "u_liam", "u_jonas"] },
];

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildSeed(now = new Date()): DB {
  const rand = rng(20261205);
  const day = 86_400_000;
  const at = (offset: number, hours = 12) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, 0, 0);
    return new Date(d.getTime() + offset * day).toISOString();
  };
  const db: DB = { version: DB_VERSION, users: [...DEMO_USERS], orgs: [], projects: [], tasks: [], activity: [], notifications: [], counters: {}, passwords: {} };
  const persona = Object.values(PERSONA_BY_ROLE);
  let n = 0;
  const id = (p: string) => `${p}_${(++n).toString(36)}`;

  for (const org of ORG_DEFS) {
    db.orgs.push({ id: org.id, name: org.name, slug: org.slug, plan: org.plan, createdAt: at(-400), memberIds: [...persona, ...org.extra] });
    let counter = 100;
    for (const p of org.projects) {
      const pid = id("prj");
      db.projects.push({
        id: pid, orgId: org.id, name: p.name, description: p.description, ownerId: p.owner, memberIds: p.members,
        status: p.status, priority: p.priority, startDate: at(p.start), dueDate: at(p.due), createdAt: at(p.start - 3), updatedAt: at(-1),
      });
      db.activity.push({ id: id("act"), orgId: org.id, projectId: pid, actorId: p.owner, type: "project.created", message: `created project "${p.name}"`, createdAt: at(p.start - 3, 9) });
      const columns: Record<string, number> = {};
      p.tasks.forEach(([title, status, priority, assignee, due, label], i) => {
        const tid = id("tsk");
        const created = at(Math.min(-2, (due ?? 0) - 20 - i), 10);
        const subtasks: Subtask[] = status === "in_progress" || status === "in_review"
          ? ["Draft approach", "Implement", "Review with team"].map((s, k) => ({ id: id("sub"), title: s, done: status === "in_review" || k === 0 }))
          : [];
        const author = p.members[Math.floor(rand() * p.members.length)]!;
        columns[status] = (columns[status] ?? 0) + 1;
        db.tasks.push({
          id: tid, key: `${org.prefix}-${counter++}`, orgId: org.id, projectId: pid, title, status, priority, assigneeId: assignee,
          reporterId: p.owner, dueDate: due === null ? null : at(due), labels: label ? [label] : [],
          description: `${title}.\n\nAcceptance criteria are tracked in the project brief; update this task as scope changes.`,
          subtasks, position: columns[status]! * 1000, version: 1, createdAt: created, updatedAt: created,
          comments: i % 3 === 0 && assignee
            ? [{ id: id("cmt"), authorId: author, body: `Heads up @${DEMO_USERS.find((u) => u.id === assignee)!.name.split(" ")[0]} — can you confirm the estimate before Thursday?`, createdAt: at(-1, 15), parentId: null, mentions: [assignee] }]
            : [],
        });
        db.activity.push({ id: id("act"), orgId: org.id, projectId: pid, taskId: tid, actorId: p.owner, type: "task.created", message: `created ${org.prefix}-${counter - 1} "${title}"`, createdAt: created });
        if (status === "done") db.activity.push({ id: id("act"), orgId: org.id, projectId: pid, taskId: tid, actorId: assignee ?? p.owner, type: "task.moved", message: `moved ${org.prefix}-${counter - 1} to Done`, createdAt: at(Math.min(-1, (due ?? -1)), 16) });
      });
    }
    db.counters[org.id] = 100 + org.projects.reduce((s, p) => s + p.tasks.length, 0);
    // Security-relevant events (for auditor / platform views)
    const people = db.orgs.at(-1)!.memberIds;
    for (let i = 0; i < 8; i++) {
      const failed = i % 4 === 3;
      const actor = people[Math.floor(rand() * people.length)]!;
      db.activity.push({ id: id("act"), orgId: org.id, actorId: actor, type: failed ? "auth.failed" : "auth.login", message: failed ? "failed sign-in attempt (incorrect password)" : "signed in", createdAt: at(-Math.floor(rand() * 6), 8 + Math.floor(rand() * 9)) });
    }
    // Notifications per persona
    const first = db.projects.find((p) => p.orgId === org.id)!;
    const myTask = (uidv: string) => db.tasks.find((t) => t.orgId === org.id && t.assigneeId === uidv);
    for (const uidv of persona) {
      const t = myTask(uidv) ?? db.tasks.find((x) => x.orgId === org.id)!;
      const items: Omit<AppNotification, "id" | "orgId" | "userId">[] = [
        { category: "assignment", title: "New assignment", body: `${t.key} “${t.title}” was assigned to you.`, read: false, createdAt: at(0, 9), href: `/tasks?task=${t.id}` },
        { category: "mention", title: "You were mentioned", body: `Elena mentioned you on ${t.key}.`, read: false, createdAt: at(-1, 15), href: `/tasks?task=${t.id}` },
        { category: "deadline", title: "Deadline approaching", body: `${t.key} is due soon.`, read: true, createdAt: at(-2, 8), href: `/tasks?task=${t.id}` },
        { category: "project", title: "Project updated", body: `${first.name} timeline was updated.`, read: true, createdAt: at(-3, 11), href: `/projects/${first.id}` },
      ];
      items.forEach((it) => db.notifications.push({ ...it, id: id("ntf"), orgId: org.id, userId: uidv }));
    }
  }
  db.users.forEach((u) => { db.passwords[u.id] = "demo1234"; });
  return db;
}
