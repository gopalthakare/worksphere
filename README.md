
# WorkSphere

### Multi-Tenant Project Management & Workflow Automation Platform

WorkSphere is a full-stack project management platform designed to help organizations manage workspaces, projects, tasks, teams, and automated workflows. It features role-based access control, task collaboration, analytics, and event-driven workflow automation.

Built using Next.js, TypeScript, Express.js, PostgreSQL, and FastAPI.

---

## Features

- **Multi-Tenant Workspaces** – Organization-specific workspaces with membership management.
- **Authentication & Authorization** – JWT authentication, refresh-token rotation, and role-based access control.
- **Project Management** – Create and manage projects, tasks, assignments, and comments.
- **Team Collaboration** – Organization invitations, member management, and role updates.
- **Conflict Resolution** – Version-based optimistic concurrency to prevent silent task overwrites.
- **Workflow Automation** – Event-triggered rules, execution queues, retries, notifications, and execution history.
- **Analytics Dashboard** – Workload, cycle-time, delivery, and project-health analytics.
- **Containerization** – Dockerfiles and Docker Compose for multi-service deployment.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15, React, TypeScript |
| Styling | Tailwind CSS |
| State Management | TanStack Query |
| Forms & Validation | React Hook Form, Zod |
| Backend API | Node.js, Express 5, TypeScript |
| Analytics Service | Python 3, FastAPI |
| Database | PostgreSQL 16 |
| Caching & Jobs | Redis, PostgreSQL-backed execution queue |
| Authentication | JWT, Refresh Token Rotation, RBAC |
| Testing | Jest, React Testing Library, Playwright, pytest |
| DevOps | Git, GitHub Actions, Docker, Docker Compose |

## Architecture

WorkSphere follows a modular, multi-service architecture.

```text
                    WorkSphere
                         |
                  Next.js Frontend
                         |
                    Express API
                         |
          +--------------+--------------+
          |              |              |
      PostgreSQL       Redis         FastAPI
          |                          Analytics
     Application Data
          |
     Workflow Queue
```

## Project Structure

```text
worksphere/
├── src/
│   ├── app/                 # Next.js routes and layouts
│   ├── components/          # Reusable UI components
│   ├── features/            # Auth, projects, tasks, team
│   ├── services/            # API clients and services
│   ├── mock/                # Test fixtures and mock handlers
│   ├── lib/                 # Utilities, permissions, validation
│   ├── config/              # Application configuration
│   ├── store/               # Session and workspace state
│   └── types/               # TypeScript definitions
├── backend/
│   ├── api/                 # Express API
│   ├── database/            # PostgreSQL migrations and schema
│   └── python/              # Python analytics service
├── tests/
│   ├── unit/
│   └── e2e/
├── docs/
│   ├── assessments/
│   └── notes/
├── .github/
│   └── workflows/           # GitHub Actions workflows
├── docker-compose.yml
├── README.md
└── package.json
```

## Getting Started

### Prerequisites

- Node.js and npm
- Python 3
- PostgreSQL 16
- Docker Desktop
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/gopalthakare/worksphere.git
cd worksphere
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy the example environment file.

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env.local
```

**Linux / macOS:**

```bash
cp .env.example .env.local
```

Configure the required environment variables before running the connected application. Never commit actual credentials or secrets.

### 4. Start the Frontend

```bash
npm run dev
```

Frontend: http://localhost:3000

### 5. Start the Backend API

```bash
npm run api:dev
```

API: http://localhost:4000

### 6. Start the Analytics Service

Follow the instructions in `backend/python/README.md`.

Analytics API: http://localhost:8000

## Application Modes

WorkSphere supports two runtime modes:

| Mode | Configuration | Description |
|---|---|---|
| Mock | `NEXT_PUBLIC_USE_MOCK=true` | Fixture-backed local development and testing |
| Connected | `NEXT_PUBLIC_USE_MOCK=false` | Uses the Express API and PostgreSQL |

Connected environments should configure `NEXT_PUBLIC_API_URL` correctly.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the frontend |
| `npm run start` | Start the production frontend |
| `npm run lint` | Run lint checks |
| `npm run typecheck` | Run TypeScript checks |
| `npm test` | Run frontend unit and component tests |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run api:dev` | Start the Express API |
| `npm run api:build` | Build the Express API |
| `npm run api:typecheck` | Check backend TypeScript types |
| `npm run api:test` | Run backend API tests |

## Testing

Run the main frontend checks:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Run end-to-end tests:

```bash
npm run test:e2e
```

Playwright uses isolated fixtures for browser testing. If its browser download is unavailable, configure `PW_CHROMIUM_PATH` to point to an installed Chromium executable.

## Docker

The project includes Dockerfiles and Docker Compose configuration for the frontend, Express API, FastAPI analytics service, PostgreSQL, and Redis.

Start the services:

```bash
docker compose up --build -d
```

Stop the services:

```bash
docker compose down
```

## Security & Reliability

- Server-side authorization and organization membership validation.
- Input validation and centralized API error handling.
- Environment-based configuration to protect credentials.
- JWT authentication and refresh-token rotation.
- Version-based optimistic concurrency for task updates.
- Activity and audit history for important operations.
- Retry-aware workflow execution.

Frontend route guards are navigation controls, not security boundaries. Protected data operations are independently authorized by the backend.

## Known Limitations

- Email delivery requires valid email-provider configuration.
- Object storage and outgoing webhook integrations require their respective provider credentials.
- Platform-wide administrator reporting is not exposed by the current Express API.
- Within-column drag reordering is paused while task filters are active.
- Invitation links can be generated for manual sharing when email delivery is not configured.

## Documentation

- `backend/api/README.md` – Express API setup and architecture.
- `backend/database/README.md` – Database setup and migrations.
- `backend/python/README.md` – Python analytics service.
- `docs/assessments/` – Assessment-specific implementation and verification documents.
- `docs/notes/` – Engineering notes and supporting documentation.

## License

Developed as part of a technical skills evaluation and learning project.
