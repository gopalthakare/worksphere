# WorkSphere ERD — initial database foundation

```mermaid
erDiagram
  USERS ||--|| PROFILES : has
  USERS ||--o{ USER_ROLES : assigned
  USERS ||--o{ ORGANIZATIONS : creates
  ORGANIZATIONS ||--o{ MEMBERSHIPS : contains
  USERS ||--o{ MEMBERSHIPS : joins
  ORGANIZATIONS ||--o{ PROJECTS : owns
  PROJECTS ||--o{ PROJECT_MEMBERS : includes
  MEMBERSHIPS ||--o{ PROJECT_MEMBERS : participates
  PROJECTS ||--o{ MILESTONES : has
  PROJECTS ||--o{ TASKS : contains
  MILESTONES o|--o{ TASKS : groups
  TASKS ||--o{ SUBTASKS : contains
  TASKS ||--o{ COMMENTS : has
  TASKS ||--o{ ATTACHMENTS : has
  ORGANIZATIONS ||--o{ ACTIVITY_EVENTS : records
  ORGANIZATIONS ||--o{ WORKFLOW_RULES : configures
  ORGANIZATIONS ||--o{ INVITATIONS : issues
  ORGANIZATIONS ||--o{ NOTIFICATIONS : scopes
  USERS ||--o{ NOTIFICATIONS : receives
  ORGANIZATIONS ||--o{ AUDIT_LOGS : records
```

All organization-owned records carry `org_id`. Relationships between projects, milestones, tasks and task children use composite foreign keys containing both the record ID and `org_id`, preventing accidental cross-tenant references at the database layer.
