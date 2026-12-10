export const openApiDocument = {
  "openapi": "3.0.3",
  "info": {
    "title": "WorkSphere API",
    "version": "1.0.0",
    "description": "Public HTTP contract for the WorkSphere Express API. All application endpoints are versioned under `/api/v1`. Browser and API clients use the bearer access token for authenticated routes; refresh sessions use an HttpOnly cookie.\n\n**Errors:** Express returns `{ error: { code, message, requestId, details? } }`; validation failures use HTTP 400 and may include field-level details. Task updates and board moves require the current task version in the `If-Match` header; missing versions return HTTP 428 and stale versions return HTTP 409 with the latest task in `current`.\n\n**Pagination:** Project and task collections return `{ items, total, page, pageSize }`. Project pageSize defaults to 9 (maximum 100); task pageSize defaults to 500 (maximum 1000).\n\n**Rate limits:** No application-level request-per-minute or per-user quota is currently enforced by this service. No `X-RateLimit-*` headers or `Retry-After` value should be assumed. Configure rate limiting at the API gateway/edge before exposing the API to untrusted clients. This is distinct from the body/upload size protections documented below.\n\n**Request-size protections:** JSON bodies are limited to 1 MiB; inbound webhook JSON is limited to 256 KiB; file uploads default to 25 MiB and are configurable through `MAX_UPLOAD_BYTES` (up to 50 MiB). The FastAPI reports service has a separate 50 MiB default upload cap controlled by `WORKSPHERE_MAX_UPLOAD_BYTES`.\n\n**Security:** Never expose `JWT_ACCESS_SECRET`, `INBOUND_WEBHOOK_SECRET`, refresh tokens, or the FastAPI service token in browser code or public logs."
  },
  "servers": [
    {
      "url": "/",
      "description": "Same origin as the deployed API service."
    },
    {
      "url": "http://127.0.0.1:4000",
      "description": "Local Express API default."
    }
  ],
  "tags": [
    {
      "name": "Operations",
      "description": "Liveness and readiness."
    },
    {
      "name": "Authentication",
      "description": "Registration, login, refresh-cookie rotation and account recovery."
    },
    {
      "name": "Organizations",
      "description": "Workspace access and details."
    },
    {
      "name": "Projects",
      "description": "Organization-scoped project CRUD and pagination."
    },
    {
      "name": "Tasks",
      "description": "Task CRUD, board movement, comments and optimistic concurrency."
    },
    {
      "name": "Members",
      "description": "Workspace members, invitations and role management."
    },
    {
      "name": "Activity",
      "description": "Workspace activity feed."
    },
    {
      "name": "Notifications",
      "description": "Current-user notifications."
    },
    {
      "name": "Search",
      "description": "Workspace-wide project and task search."
    },
    {
      "name": "Invitations",
      "description": "Public invitation preview and acceptance."
    },
    {
      "name": "Analytics",
      "description": "Authenticated organization-scoped analytics proxy."
    },
    {
      "name": "Files",
      "description": "Workspace-scoped file upload and download."
    },
    {
      "name": "Webhooks",
      "description": "Signed inbound webhook receiver."
    },
    {
      "name": "Workflows",
      "description": "Workflow rules and execution history."
    }
  ],
  "paths": {
    "/api/v1/health": {
      "get": {
        "operationId": "getApiHealth",
        "summary": "Liveness check",
        "tags": [
          "Operations"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "example": {
                    "status": "ok",
                    "service": "worksphere-api",
                    "timestamp": "2026-12-10T12:00:00.000Z"
                  }
                }
              }
            }
          }
        },
        "description": "Confirms that the Express process is responding. Does not query PostgreSQL."
      }
    },
    "/api/v1/ready": {
      "get": {
        "operationId": "getApiReadiness",
        "summary": "Readiness check",
        "tags": [
          "Operations"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "example": {
                    "status": "ready",
                    "service": "worksphere-api",
                    "dependencies": {
                      "postgres": "connected"
                    },
                    "timestamp": "2026-12-10T12:00:00.000Z"
                  }
                }
              }
            }
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Checks PostgreSQL connectivity. Returns 503 when the database check fails."
      }
    },
    "/api/v1/auth/register": {
      "post": {
        "operationId": "register",
        "summary": "Create an account and workspace",
        "tags": [
          "Authentication"
        ],
        "responses": {
          "201": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/AuthSession"
                },
                "example": {
                  "user": {
                    "id": "00000000-0000-4000-8000-000000000001",
                    "email": "alex@example.com",
                    "name": "Alex Morgan",
                    "title": "Workspace owner",
                    "role": "org_owner",
                    "hue": 124
                  },
                  "orgId": "00000000-0000-4000-8000-000000000010",
                  "accessToken": "<access-token>"
                }
              }
            },
            "headers": {
              "Set-Cookie": {
                "description": "HttpOnly, SameSite=Lax refresh cookie scoped to /api/v1/auth; Secure is added in production.",
                "schema": {
                  "type": "string"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          },
          "500": {
            "$ref": "#/components/responses/InternalError"
          }
        },
        "description": "Creates the user, a new workspace and an owner membership. Sets the refresh token in an HttpOnly cookie; the access token is returned in JSON.",
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "name",
                  "email",
                  "password",
                  "orgName"
                ],
                "properties": {
                  "name": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 120
                  },
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 320
                  },
                  "password": {
                    "type": "string",
                    "minLength": 8,
                    "maxLength": 128,
                    "description": "Must contain at least one number."
                  },
                  "orgName": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 120
                  }
                },
                "example": {
                  "name": "Alex Morgan",
                  "email": "alex@example.com",
                  "password": "WorkSphere123",
                  "orgName": "Acme Studio"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/auth/login": {
      "post": {
        "operationId": "login",
        "summary": "Sign in",
        "tags": [
          "Authentication"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/AuthSession"
                },
                "example": {
                  "user": {
                    "id": "00000000-0000-4000-8000-000000000001",
                    "email": "alex@example.com",
                    "name": "Alex Morgan",
                    "title": "Workspace owner",
                    "role": "org_owner",
                    "hue": 124
                  },
                  "orgId": "00000000-0000-4000-8000-000000000010",
                  "accessToken": "<access-token>"
                }
              }
            },
            "headers": {
              "Set-Cookie": {
                "description": "HttpOnly, SameSite=Lax refresh cookie scoped to /api/v1/auth; Secure is added in production.",
                "schema": {
                  "type": "string"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "500": {
            "$ref": "#/components/responses/InternalError"
          }
        },
        "description": "Returns an access JWT and sets a rotated-session refresh cookie. A generic credential error is returned for unknown email or incorrect password.",
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "email",
                  "password"
                ],
                "properties": {
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 320
                  },
                  "password": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 128
                  },
                  "remember": {
                    "type": "boolean",
                    "default": true
                  }
                },
                "example": {
                  "email": "alex@example.com",
                  "password": "WorkSphere123",
                  "remember": true
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/auth/refresh": {
      "post": {
        "operationId": "refreshSession",
        "summary": "Refresh and rotate the session",
        "tags": [
          "Authentication"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/AuthSession"
                }
              }
            },
            "headers": {
              "Set-Cookie": {
                "description": "HttpOnly, SameSite=Lax refresh cookie scoped to /api/v1/auth; Secure is added in production.",
                "schema": {
                  "type": "string"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "500": {
            "$ref": "#/components/responses/InternalError"
          }
        },
        "description": "Requires the HttpOnly worksphere_refresh cookie. Rotates the refresh token and returns a new short-lived access JWT.",
        "security": [
          {
            "RefreshCookie": []
          }
        ]
      }
    },
    "/api/v1/auth/logout": {
      "post": {
        "operationId": "logout",
        "summary": "Sign out",
        "tags": [
          "Authentication"
        ],
        "responses": {
          "204": {
            "description": "Refresh cookie cleared and session revoked when present.",
            "headers": {
              "Set-Cookie": {
                "description": "Clears the HttpOnly worksphere_refresh cookie by setting Max-Age=0.",
                "schema": {
                  "type": "string"
                }
              }
            }
          }
        },
        "description": "Clears the worksphere_refresh cookie. Safe to call when no cookie is present.",
        "security": [
          {
            "RefreshCookie": []
          }
        ]
      }
    },
    "/api/v1/auth/me": {
      "get": {
        "operationId": "getCurrentUser",
        "summary": "Get the current user and workspace",
        "tags": [
          "Authentication"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "user": {
                      "$ref": "#/components/schemas/User"
                    },
                    "orgId": {
                      "type": "string",
                      "format": "uuid"
                    }
                  },
                  "example": {
                    "user": {
                      "id": "00000000-0000-4000-8000-000000000001",
                      "email": "alex@example.com",
                      "name": "Alex Morgan",
                      "title": "Workspace owner",
                      "role": "org_owner",
                      "hue": 124
                    },
                    "orgId": "00000000-0000-4000-8000-000000000010"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    },
    "/api/v1/auth/select-workspace": {
      "post": {
        "operationId": "selectWorkspace",
        "summary": "Switch the active workspace",
        "tags": [
          "Authentication"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/AuthSession"
                }
              }
            },
            "headers": {
              "Set-Cookie": {
                "description": "HttpOnly, SameSite=Lax refresh cookie scoped to /api/v1/auth; Secure is added in production.",
                "schema": {
                  "type": "string"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "description": "Requires membership in the selected workspace. Revokes the previous refresh token, sets a new cookie, and returns a new access token.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "orgId"
                ],
                "properties": {
                  "orgId": {
                    "type": "string",
                    "format": "uuid"
                  }
                },
                "example": {
                  "orgId": "00000000-0000-4000-8000-000000000010"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/auth/forgot-password": {
      "post": {
        "operationId": "requestPasswordReset",
        "summary": "Request a password reset",
        "tags": [
          "Authentication"
        ],
        "responses": {
          "202": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "sent": {
                      "type": "boolean"
                    },
                    "email": {
                      "type": "string"
                    }
                  },
                  "example": {
                    "sent": true,
                    "email": "If an account exists, a reset link will be sent."
                  }
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "500": {
            "$ref": "#/components/responses/InternalError"
          }
        },
        "description": "Always returns a generic response to avoid disclosing whether an email address is registered.",
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "email"
                ],
                "properties": {
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 320
                  }
                },
                "example": {
                  "email": "alex@example.com"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/auth/reset-password": {
      "post": {
        "operationId": "resetPassword",
        "summary": "Reset a password",
        "tags": [
          "Authentication"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "ok": {
                      "type": "boolean",
                      "example": true
                    }
                  },
                  "example": {
                    "ok": true
                  }
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "500": {
            "$ref": "#/components/responses/InternalError"
          }
        },
        "description": "Consumes a single-use reset token and revokes active refresh sessions.",
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "token",
                  "password"
                ],
                "properties": {
                  "token": {
                    "type": "string",
                    "minLength": 32,
                    "maxLength": 128
                  },
                  "password": {
                    "type": "string",
                    "minLength": 8,
                    "maxLength": 128,
                    "description": "Must contain at least one number."
                  }
                },
                "example": {
                  "token": "<single-use-reset-token>",
                  "password": "NewWorkSphere123"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations": {
      "get": {
        "operationId": "listOrganizations",
        "summary": "List the caller's workspaces",
        "tags": [
          "Organizations"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/Organization"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}": {
      "get": {
        "operationId": "getOrganization",
        "summary": "Get a workspace",
        "tags": [
          "Organizations"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Organization"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/projects": {
      "get": {
        "operationId": "listProjects",
        "summary": "List projects",
        "tags": [
          "Projects"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ProjectPage"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "description": "Returns a paginated result. pageSize is clamped to 1–100; defaults to 9.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "page",
            "in": "query",
            "schema": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            },
            "description": "1-based page number."
          },
          {
            "name": "pageSize",
            "in": "query",
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 9
            }
          },
          {
            "name": "q",
            "in": "query",
            "schema": {
              "type": "string"
            },
            "description": "Search project name and description."
          },
          {
            "name": "status",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "all",
                "planning",
                "active",
                "on_hold",
                "completed",
                "archived"
              ],
              "default": "all"
            }
          },
          {
            "name": "priority",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "all",
                "low",
                "medium",
                "high",
                "urgent"
              ],
              "default": "all"
            }
          },
          {
            "name": "sort",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "name",
                "dueDate",
                "progress",
                "updatedAt"
              ],
              "default": "updatedAt"
            }
          },
          {
            "name": "dir",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "asc",
                "desc"
              ],
              "default": "desc"
            }
          }
        ]
      },
      "post": {
        "operationId": "createProject",
        "summary": "Create a project",
        "tags": [
          "Projects"
        ],
        "responses": {
          "201": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Project"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "422": {
            "$ref": "#/components/responses/UnprocessableEntity"
          },
          "500": {
            "$ref": "#/components/responses/InternalError"
          }
        },
        "description": "Owner and project-manager roles only. Every owner/member ID must belong to this workspace.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProjectInput"
              },
              "example": {
                "name": "Website redesign",
                "description": "Refresh the customer portal",
                "status": "active",
                "priority": "high",
                "memberIds": []
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/projects/{projectId}": {
      "get": {
        "operationId": "getProject",
        "summary": "Get a project",
        "tags": [
          "Projects"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Project"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "projectId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      },
      "patch": {
        "operationId": "updateProject",
        "summary": "Update a project",
        "tags": [
          "Projects"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Project"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "422": {
            "$ref": "#/components/responses/UnprocessableEntity"
          }
        },
        "description": "Owner and project-manager roles only.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "projectId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "description": "Partial update; only supplied fields are changed.",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "name": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 160
                  },
                  "description": {
                    "type": "string",
                    "maxLength": 10000,
                    "default": ""
                  },
                  "ownerId": {
                    "type": "string",
                    "format": "uuid"
                  },
                  "memberIds": {
                    "type": "array",
                    "items": {
                      "type": "string",
                      "format": "uuid"
                    }
                  },
                  "status": {
                    "type": "string",
                    "enum": [
                      "planning",
                      "active",
                      "on_hold",
                      "completed",
                      "archived"
                    ],
                    "default": "planning"
                  },
                  "priority": {
                    "type": "string",
                    "enum": [
                      "low",
                      "medium",
                      "high",
                      "urgent"
                    ],
                    "default": "medium"
                  },
                  "startDate": {
                    "type": "string",
                    "nullable": true
                  },
                  "dueDate": {
                    "type": "string",
                    "nullable": true
                  }
                }
              },
              "example": {
                "status": "active",
                "priority": "urgent"
              }
            }
          }
        }
      },
      "delete": {
        "operationId": "deleteProject",
        "summary": "Delete a project",
        "tags": [
          "Projects"
        ],
        "responses": {
          "204": {
            "description": "Successful response."
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "description": "Owner role only.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "projectId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/projects/{projectId}/archive": {
      "post": {
        "operationId": "toggleProjectArchive",
        "summary": "Archive or restore a project",
        "tags": [
          "Projects"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Project"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "description": "Owner and project-manager roles only. Toggles archived projects back to active.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "projectId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/tasks": {
      "get": {
        "operationId": "listTasks",
        "summary": "List tasks",
        "tags": [
          "Tasks"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/TaskPage"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "description": "Returns a paginated result. pageSize is clamped to 1–1000; defaults to 500.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "page",
            "in": "query",
            "schema": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            }
          },
          {
            "name": "pageSize",
            "in": "query",
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 1000,
              "default": 500
            }
          },
          {
            "name": "projectId",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "status",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "all",
                "backlog",
                "todo",
                "in_progress",
                "in_review",
                "done"
              ]
            }
          },
          {
            "name": "priority",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "all",
                "low",
                "medium",
                "high",
                "urgent"
              ]
            }
          },
          {
            "name": "assigneeId",
            "in": "query",
            "schema": {
              "type": "string"
            },
            "description": "User UUID, all, or unassigned."
          },
          {
            "name": "q",
            "in": "query",
            "schema": {
              "type": "string"
            },
            "description": "Search task key, title and labels."
          },
          {
            "name": "sort",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "position",
                "title",
                "priority",
                "dueDate",
                "updatedAt"
              ],
              "default": "position"
            }
          },
          {
            "name": "dir",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "asc",
                "desc"
              ],
              "default": "asc"
            }
          }
        ]
      },
      "post": {
        "operationId": "createTask",
        "summary": "Create a task",
        "tags": [
          "Tasks"
        ],
        "responses": {
          "201": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Task"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "422": {
            "$ref": "#/components/responses/UnprocessableEntity"
          }
        },
        "description": "Requires workspace membership and project access. Auditors are read-only.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TaskInput"
              },
              "example": {
                "projectId": "00000000-0000-4000-8000-000000000020",
                "title": "Add API documentation",
                "status": "todo",
                "priority": "high",
                "labels": [
                  "assessment-13"
                ]
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/tasks/{taskId}": {
      "get": {
        "operationId": "getTask",
        "summary": "Get a task",
        "tags": [
          "Tasks"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Task"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "taskId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      },
      "patch": {
        "operationId": "updateTask",
        "summary": "Update a task",
        "tags": [
          "Tasks"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Task"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          },
          "422": {
            "$ref": "#/components/responses/UnprocessableEntity"
          },
          "428": {
            "$ref": "#/components/responses/PreconditionRequired"
          }
        },
        "description": "Partial update. Version conflicts return HTTP 409 with the current task in the top-level current property.  Requires the current task version in the If-Match header.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "taskId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "If-Match",
            "in": "header",
            "required": true,
            "description": "Current task version from the task response. The server rejects missing or invalid versions with HTTP 428 and stale versions with HTTP 409.",
            "schema": {
              "type": "integer",
              "minimum": 1
            },
            "example": 3
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "title": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 200
                  },
                  "description": {
                    "type": "string",
                    "maxLength": 10000
                  },
                  "status": {
                    "type": "string",
                    "enum": [
                      "backlog",
                      "todo",
                      "in_progress",
                      "in_review",
                      "done"
                    ]
                  },
                  "priority": {
                    "type": "string",
                    "enum": [
                      "low",
                      "medium",
                      "high",
                      "urgent"
                    ]
                  },
                  "assigneeId": {
                    "type": "string",
                    "format": "uuid",
                    "nullable": true
                  },
                  "dueDate": {
                    "type": "string",
                    "nullable": true
                  },
                  "labels": {
                    "type": "array",
                    "maxItems": 20,
                    "items": {
                      "type": "string"
                    }
                  },
                  "subtasks": {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "required": [
                        "id",
                        "title",
                        "done"
                      ],
                      "properties": {
                        "id": {
                          "type": "string"
                        },
                        "title": {
                          "type": "string",
                          "minLength": 1,
                          "maxLength": 200
                        },
                        "done": {
                          "type": "boolean"
                        }
                      }
                    }
                  }
                }
              },
              "example": {
                "title": "Update task priority",
                "priority": "urgent"
              }
            }
          }
        }
      },
      "delete": {
        "operationId": "deleteTask",
        "summary": "Delete a task",
        "tags": [
          "Tasks"
        ],
        "responses": {
          "204": {
            "description": "Successful response."
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "taskId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/tasks/{taskId}/move": {
      "post": {
        "operationId": "moveTask",
        "summary": "Move a task between board columns",
        "tags": [
          "Tasks"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Task"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          },
          "422": {
            "$ref": "#/components/responses/UnprocessableEntity"
          },
          "428": {
            "$ref": "#/components/responses/PreconditionRequired"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "taskId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          },
          {
            "name": "If-Match",
            "in": "header",
            "required": true,
            "description": "Current task version from the task response. The server rejects missing or invalid versions with HTTP 428 and stale versions with HTTP 409.",
            "schema": {
              "type": "integer",
              "minimum": 1
            },
            "example": 3
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "status",
                  "index"
                ],
                "properties": {
                  "status": {
                    "type": "string",
                    "enum": [
                      "backlog",
                      "todo",
                      "in_progress",
                      "in_review",
                      "done"
                    ]
                  },
                  "index": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 10000
                  }
                },
                "example": {
                  "status": "in_progress",
                  "index": 0
                }
              }
            }
          }
        },
        "description": " Requires the current task version in the If-Match header."
      }
    },
    "/api/v1/organizations/{orgId}/tasks/{taskId}/comments": {
      "post": {
        "operationId": "createTaskComment",
        "summary": "Add a task comment",
        "tags": [
          "Tasks"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Task"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "422": {
            "$ref": "#/components/responses/UnprocessableEntity"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "taskId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "body"
                ],
                "properties": {
                  "body": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 10000
                  },
                  "parentId": {
                    "type": "string",
                    "format": "uuid",
                    "nullable": true
                  }
                },
                "example": {
                  "body": "The API reference is ready for review."
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/members": {
      "get": {
        "operationId": "listMembers",
        "summary": "List workspace members",
        "tags": [
          "Members"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string",
                        "format": "uuid"
                      },
                      "email": {
                        "type": "string",
                        "format": "email"
                      },
                      "name": {
                        "type": "string"
                      },
                      "role": {
                        "type": "string"
                      },
                      "title": {
                        "type": "string"
                      },
                      "hue": {
                        "type": "integer"
                      },
                      "openTasks": {
                        "type": "integer"
                      },
                      "projects": {
                        "type": "integer"
                      }
                    }
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/members/invitations": {
      "get": {
        "operationId": "listMemberInvitations",
        "summary": "List workspace invitations",
        "tags": [
          "Members"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "description": "Owner and project-manager roles only. Returns up to 100 invitations.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      },
      "post": {
        "operationId": "createMemberInvitation",
        "summary": "Invite a workspace member",
        "tags": [
          "Members"
        ],
        "responses": {
          "201": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "example": {
                    "invitation": {
                      "id": "00000000-0000-4000-8000-000000000030",
                      "email": "teammate@example.com",
                      "role": "team_member",
                      "status": "pending",
                      "expiresAt": "2026-12-17T12:00:00.000Z"
                    },
                    "delivery": "sent"
                  }
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          }
        },
        "description": "Owner and project-manager roles only. Project managers can invite team members only. Invitations expire after seven days.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "email"
                ],
                "properties": {
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 320
                  },
                  "role": {
                    "type": "string",
                    "enum": [
                      "project_manager",
                      "team_member",
                      "auditor"
                    ],
                    "default": "team_member"
                  }
                },
                "example": {
                  "email": "teammate@example.com",
                  "role": "team_member"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/members/invitations/{invitationId}": {
      "delete": {
        "operationId": "revokeMemberInvitation",
        "summary": "Revoke a pending invitation",
        "tags": [
          "Members"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "example": {
                    "id": "00000000-0000-4000-8000-000000000030",
                    "status": "revoked"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "invitationId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/members/{userId}/role": {
      "patch": {
        "operationId": "changeMemberRole",
        "summary": "Change a member role",
        "tags": [
          "Members"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "description": "Owner role only. Workspace ownership transfer is handled separately.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "userId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "role"
                ],
                "properties": {
                  "role": {
                    "type": "string",
                    "enum": [
                      "project_manager",
                      "team_member",
                      "auditor"
                    ]
                  }
                },
                "example": {
                  "role": "auditor"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/members/{userId}": {
      "delete": {
        "operationId": "removeMember",
        "summary": "Remove a workspace member",
        "tags": [
          "Members"
        ],
        "responses": {
          "204": {
            "description": "Successful response."
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "userId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/activity": {
      "get": {
        "operationId": "listActivity",
        "summary": "List workspace activity",
        "tags": [
          "Activity"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "projectId",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "taskId",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "securityOnly",
            "in": "query",
            "schema": {
              "type": "boolean",
              "default": false
            }
          },
          {
            "name": "limit",
            "in": "query",
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 100,
              "default": 30
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/notifications": {
      "get": {
        "operationId": "listNotifications",
        "summary": "List current-user notifications",
        "tags": [
          "Notifications"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "description": "Returns up to 100 notifications for the authenticated user in this workspace.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/notifications/read-all": {
      "post": {
        "operationId": "markAllNotificationsRead",
        "summary": "Mark all notifications as read",
        "tags": [
          "Notifications"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "example": {
                    "ok": true
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/notifications/{notificationId}/read": {
      "post": {
        "operationId": "markNotificationRead",
        "summary": "Mark a notification as read",
        "tags": [
          "Notifications"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "example": {
                    "id": "00000000-0000-4000-8000-000000000040"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "notificationId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/search": {
      "get": {
        "operationId": "searchWorkspace",
        "summary": "Search workspace projects and tasks",
        "tags": [
          "Search"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "projects": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/Project"
                      }
                    },
                    "tasks": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/Task"
                      }
                    }
                  },
                  "example": {
                    "projects": [],
                    "tasks": []
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "description": "Returns up to four projects and six tasks matching the search query.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "q",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string"
            },
            "description": "Search query. Empty query returns empty arrays."
          }
        ]
      }
    },
    "/api/v1/invitations/preview": {
      "get": {
        "operationId": "previewInvitation",
        "summary": "Preview an invitation",
        "tags": [
          "Invitations"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "example": {
                    "email": "teammate@example.com",
                    "role": "team_member",
                    "organizationName": "Acme Studio",
                    "expiresAt": "2026-12-17T12:00:00.000Z"
                  }
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "410": {
            "$ref": "#/components/responses/Gone"
          }
        },
        "description": "Public endpoint. Uses no-store caching; an invalid or expired token is rejected.",
        "parameters": [
          {
            "name": "token",
            "in": "query",
            "required": true,
            "schema": {
              "type": "string",
              "minLength": 32,
              "maxLength": 128
            }
          }
        ]
      }
    },
    "/api/v1/invitations/accept": {
      "post": {
        "operationId": "acceptInvitation",
        "summary": "Accept an invitation",
        "tags": [
          "Invitations"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/AuthSession"
                }
              }
            },
            "headers": {
              "Set-Cookie": {
                "description": "HttpOnly, SameSite=Lax refresh cookie scoped to /api/v1/auth; Secure is added in production.",
                "schema": {
                  "type": "string"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          },
          "410": {
            "$ref": "#/components/responses/Gone"
          },
          "201": {
            "description": "Invitation accepted and a new account was created.",
            "headers": {
              "Set-Cookie": {
                "description": "HttpOnly, SameSite=Lax refresh cookie scoped to /api/v1/auth; Secure is added in production.",
                "schema": {
                  "type": "string"
                }
              }
            },
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/AuthSession"
                }
              }
            }
          }
        },
        "description": "Public endpoint. Creates or joins the account, accepts the invitation, then sets an HttpOnly refresh cookie.",
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "token",
                  "name",
                  "password"
                ],
                "properties": {
                  "token": {
                    "type": "string",
                    "minLength": 32,
                    "maxLength": 128
                  },
                  "name": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 120
                  },
                  "password": {
                    "type": "string",
                    "minLength": 8,
                    "maxLength": 128,
                    "description": "Must contain at least one number."
                  }
                },
                "example": {
                  "token": "<invitation-token>",
                  "name": "Taylor Lee",
                  "password": "WorkSphere123"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/analytics/summary": {
      "get": {
        "operationId": "getAnalyticsSummary",
        "summary": "Get workspace analytics summary",
        "tags": [
          "Analytics"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Requires an authenticated workspace member. Express enforces project visibility and sends task snapshots to FastAPI server-to-server. The synchronous dataset is capped at 10,000 tasks.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/analytics/workload": {
      "get": {
        "operationId": "getAnalyticsWorkload",
        "summary": "Get workload analytics",
        "tags": [
          "Analytics"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Requires an authenticated workspace member. Express enforces project visibility and sends task snapshots to FastAPI server-to-server. The synchronous dataset is capped at 10,000 tasks.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/analytics/cycle-time": {
      "get": {
        "operationId": "getAnalyticsCycleTime",
        "summary": "Get cycle-time analytics",
        "tags": [
          "Analytics"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Requires an authenticated workspace member. Express enforces project visibility and sends task snapshots to FastAPI server-to-server. The synchronous dataset is capped at 10,000 tasks.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/analytics/delivery": {
      "get": {
        "operationId": "getAnalyticsDelivery",
        "summary": "Get delivery analytics",
        "tags": [
          "Analytics"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Requires an authenticated workspace member. Express enforces project visibility and sends task snapshots to FastAPI server-to-server. The synchronous dataset is capped at 10,000 tasks.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/analytics/projects/{projectId}/health": {
      "get": {
        "operationId": "getProjectAnalyticsHealth",
        "summary": "Get analytics health for a project",
        "tags": [
          "Analytics"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object"
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Checks project visibility before requesting the analytics service.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "projectId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/files": {
      "get": {
        "operationId": "listFiles",
        "summary": "List workspace files",
        "tags": [
          "Files"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "description": "Returns up to 250 files visible to the authenticated member.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/files/upload": {
      "post": {
        "operationId": "uploadFile",
        "summary": "Upload a workspace file",
        "tags": [
          "Files"
        ],
        "responses": {
          "201": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "example": {
                    "id": "00000000-0000-4000-8000-000000000050",
                    "fileName": "design.pdf",
                    "mimeType": "application/pdf",
                    "byteSize": 2048,
                    "createdAt": "2026-12-10T12:00:00.000Z"
                  }
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "413": {
            "$ref": "#/components/responses/PayloadTooLarge"
          },
          "415": {
            "$ref": "#/components/responses/UnsupportedMediaType"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Requires a non-empty file and either x-project-id or x-task-id. Allowed file extensions: pdf, doc/docx, xls/xlsx, csv, txt, png/jpg/jpeg/gif/webp, zip, ppt/pptx. Default maximum is 25 MiB (MAX_UPLOAD_BYTES config).",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "x-file-name",
            "in": "header",
            "required": true,
            "schema": {
              "type": "string"
            },
            "description": "URL-encoded file name."
          },
          {
            "name": "x-project-id",
            "in": "header",
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Project scope; provide this or x-task-id."
          },
          {
            "name": "x-task-id",
            "in": "header",
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Task scope; provide this or x-project-id."
          },
          {
            "name": "Content-Type",
            "in": "header",
            "schema": {
              "type": "string"
            },
            "description": "File media type."
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/octet-stream": {
              "schema": {
                "type": "string",
                "format": "binary"
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/files/{fileId}/download": {
      "get": {
        "operationId": "downloadFile",
        "summary": "Get a temporary file download URL",
        "tags": [
          "Files"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "url": {
                      "type": "string",
                      "format": "uri"
                    }
                  },
                  "example": {
                    "url": "https://storage.example/signed-download-url"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "fileId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/files/{fileId}": {
      "delete": {
        "operationId": "deleteFile",
        "summary": "Delete a workspace file",
        "tags": [
          "Files"
        ],
        "responses": {
          "204": {
            "description": "Successful response."
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Uploader or workspace manager can delete; auditors are read-only.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "fileId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/webhooks/events": {
      "post": {
        "operationId": "receiveWebhookEvent",
        "summary": "Receive a signed webhook event",
        "tags": [
          "Webhooks"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebhookReceipt"
                },
                "example": {
                  "received": true,
                  "duplicate": false,
                  "eventId": "evt_12345"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "503": {
            "$ref": "#/components/responses/ServiceUnavailable"
          }
        },
        "description": "Public inbound integration endpoint protected by HMAC-SHA256. Duplicate provider/event IDs are acknowledged idempotently. The raw JSON body is limited to 256 KiB.",
        "security": [
          {
            "WebhookSignature": []
          }
        ],
        "parameters": [
          {
            "name": "x-worksphere-signature",
            "in": "header",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-f0-9]{64}$"
            },
            "description": "Lowercase hexadecimal HMAC-SHA256 of the exact raw request body."
          },
          {
            "name": "x-webhook-provider",
            "in": "header",
            "required": false,
            "schema": {
              "type": "string",
              "maxLength": 80,
              "default": "external"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "description": "The exact bytes of this JSON body are used to verify the HMAC signature.",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/WebhookEvent"
              },
              "example": {
                "id": "evt_12345",
                "type": "project.updated",
                "data": {
                  "projectId": "00000000-0000-4000-8000-000000000020"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/workflows": {
      "get": {
        "operationId": "listWorkflows",
        "summary": "List workflow automation rules",
        "tags": [
          "Workflows"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/WorkflowRule"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          }
        },
        "description": "Owner and project-manager roles only.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ]
      },
      "post": {
        "operationId": "createWorkflow",
        "summary": "Create a workflow automation rule",
        "tags": [
          "Workflows"
        ],
        "responses": {
          "201": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WorkflowRule"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          }
        },
        "description": "Owner and project-manager roles only. project.due_soon cannot use notify_assignee.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "required": [
                  "name",
                  "triggerEvent",
                  "action"
                ],
                "properties": {
                  "name": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 120
                  },
                  "triggerEvent": {
                    "type": "string",
                    "enum": [
                      "task.created",
                      "task.completed",
                      "task.overdue",
                      "project.due_soon"
                    ]
                  },
                  "action": {
                    "type": "string",
                    "enum": [
                      "notify_owner",
                      "notify_assignee",
                      "flag_project"
                    ]
                  }
                },
                "example": {
                  "name": "Notify owner on task completion",
                  "triggerEvent": "task.completed",
                  "action": "notify_owner"
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/organizations/{orgId}/workflows/{ruleId}/runs": {
      "get": {
        "operationId": "listWorkflowRuns",
        "summary": "List recent executions for a workflow",
        "tags": [
          "Workflows"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "array",
                  "items": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "description": "Returns up to 30 executions, newest first.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "ruleId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    },
    "/api/v1/organizations/{orgId}/workflows/{ruleId}": {
      "patch": {
        "operationId": "updateWorkflow",
        "summary": "Update a workflow rule",
        "tags": [
          "Workflows"
        ],
        "responses": {
          "200": {
            "description": "Successful response.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WorkflowRule"
                }
              }
            }
          },
          "400": {
            "$ref": "#/components/responses/BadRequest"
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          },
          "409": {
            "$ref": "#/components/responses/Conflict"
          }
        },
        "description": "Owner and project-manager roles only. Disabling a rule cancels queued and retry executions.",
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "ruleId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "description": "JSON request body",
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "name": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 120
                  },
                  "enabled": {
                    "type": "boolean"
                  }
                },
                "minProperties": 1,
                "example": {
                  "enabled": false
                }
              }
            }
          }
        }
      },
      "delete": {
        "operationId": "deleteWorkflow",
        "summary": "Delete a workflow rule",
        "tags": [
          "Workflows"
        ],
        "responses": {
          "204": {
            "description": "Successful response."
          },
          "401": {
            "$ref": "#/components/responses/Unauthorized"
          },
          "403": {
            "$ref": "#/components/responses/Forbidden"
          },
          "404": {
            "$ref": "#/components/responses/NotFound"
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ],
        "parameters": [
          {
            "name": "orgId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            },
            "description": "Workspace identifier."
          },
          {
            "name": "ruleId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "format": "uuid"
            }
          }
        ]
      }
    }
  },
  "components": {
    "schemas": {
      "ErrorDetail": {
        "type": "object",
        "properties": {
          "path": {
            "oneOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "oneOf": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "integer"
                    }
                  ]
                }
              }
            ],
            "example": "email"
          },
          "message": {
            "type": "string",
            "example": "Invalid email address"
          },
          "code": {
            "type": "string",
            "example": "invalid_string"
          }
        },
        "required": [
          "path",
          "message",
          "code"
        ]
      },
      "ApiErrorEnvelope": {
        "type": "object",
        "properties": {
          "error": {
            "type": "object",
            "properties": {
              "code": {
                "type": "string",
                "example": "VALIDATION_ERROR"
              },
              "message": {
                "type": "string",
                "example": "Request body did not pass validation."
              },
              "requestId": {
                "type": "string",
                "example": "req_01JABC123"
              },
              "details": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/ErrorDetail"
                }
              }
            },
            "required": [
              "code",
              "message",
              "requestId"
            ]
          },
          "current": {
            "type": "object",
            "description": "Present on task version conflicts; contains the latest task snapshot."
          }
        },
        "required": [
          "error"
        ],
        "example": {
          "error": {
            "code": "VALIDATION_ERROR",
            "message": "Request body did not pass validation.",
            "requestId": "req_01JABC123",
            "details": [
              {
                "path": "email",
                "message": "Invalid email address",
                "code": "invalid_format"
              }
            ]
          }
        }
      },
      "User": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "email": {
            "type": "string",
            "format": "email"
          },
          "name": {
            "type": "string"
          },
          "title": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "enum": [
              "org_owner",
              "project_manager",
              "team_member",
              "auditor"
            ]
          },
          "hue": {
            "type": "integer"
          }
        },
        "required": [
          "id",
          "email",
          "name",
          "title",
          "role",
          "hue"
        ]
      },
      "AuthSession": {
        "type": "object",
        "properties": {
          "user": {
            "$ref": "#/components/schemas/User"
          },
          "orgId": {
            "type": "string",
            "format": "uuid"
          },
          "accessToken": {
            "type": "string",
            "description": "Short-lived JWT. Send it as Authorization: Bearer <token>."
          }
        },
        "required": [
          "user",
          "orgId",
          "accessToken"
        ],
        "example": {
          "user": {
            "id": "00000000-0000-4000-8000-000000000001",
            "email": "alex@example.com",
            "name": "Alex Morgan",
            "title": "Workspace owner",
            "role": "org_owner",
            "hue": 124
          },
          "orgId": "00000000-0000-4000-8000-000000000010",
          "accessToken": "<access-token>"
        }
      },
      "Organization": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string"
          },
          "slug": {
            "type": "string"
          },
          "plan": {
            "type": "string",
            "example": "Starter"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "memberIds": {
            "type": "array",
            "items": {
              "type": "string",
              "format": "uuid"
            }
          }
        },
        "required": [
          "id",
          "name",
          "slug",
          "plan",
          "createdAt",
          "memberIds"
        ]
      },
      "Project": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "orgId": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "ownerId": {
            "type": "string",
            "format": "uuid"
          },
          "memberIds": {
            "type": "array",
            "items": {
              "type": "string",
              "format": "uuid"
            }
          },
          "status": {
            "type": "string",
            "enum": [
              "planning",
              "active",
              "on_hold",
              "completed",
              "archived"
            ]
          },
          "priority": {
            "type": "string",
            "enum": [
              "low",
              "medium",
              "high",
              "urgent"
            ]
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "dueDate": {
            "type": "string",
            "format": "date-time"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          },
          "stats": {
            "type": "object",
            "properties": {
              "total": {
                "type": "integer"
              },
              "done": {
                "type": "integer"
              },
              "overdue": {
                "type": "integer"
              },
              "progress": {
                "type": "integer",
                "minimum": 0,
                "maximum": 100
              }
            }
          }
        },
        "required": [
          "id",
          "orgId",
          "name",
          "description",
          "ownerId",
          "memberIds",
          "status",
          "priority",
          "startDate",
          "dueDate",
          "createdAt",
          "updatedAt",
          "stats"
        ]
      },
      "Task": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "key": {
            "type": "string",
            "example": "TSK-001"
          },
          "orgId": {
            "type": "string",
            "format": "uuid"
          },
          "projectId": {
            "type": "string",
            "format": "uuid"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "status": {
            "type": "string",
            "enum": [
              "backlog",
              "todo",
              "in_progress",
              "in_review",
              "done"
            ]
          },
          "priority": {
            "type": "string",
            "enum": [
              "low",
              "medium",
              "high",
              "urgent"
            ]
          },
          "assigneeId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "reporterId": {
            "type": "string",
            "format": "uuid"
          },
          "dueDate": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "labels": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "subtasks": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "title": {
                  "type": "string"
                },
                "done": {
                  "type": "boolean"
                }
              },
              "required": [
                "id",
                "title",
                "done"
              ]
            }
          },
          "comments": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "authorId": {
                  "type": "string"
                },
                "body": {
                  "type": "string"
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "parentId": {
                  "type": "string",
                  "nullable": true
                },
                "mentions": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              }
            }
          },
          "position": {
            "type": "integer"
          },
          "version": {
            "type": "integer"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "id",
          "key",
          "orgId",
          "projectId",
          "title",
          "description",
          "status",
          "priority",
          "assigneeId",
          "reporterId",
          "dueDate",
          "labels",
          "subtasks",
          "comments",
          "position",
          "version",
          "createdAt",
          "updatedAt"
        ]
      },
      "ProjectPage": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/Project"
            }
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "page": {
            "type": "integer",
            "minimum": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100
          }
        },
        "required": [
          "items",
          "total",
          "page",
          "pageSize"
        ],
        "example": {
          "items": [],
          "total": 0,
          "page": 1,
          "pageSize": 9
        }
      },
      "TaskPage": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/Task"
            }
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "page": {
            "type": "integer",
            "minimum": 1
          },
          "pageSize": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          }
        },
        "required": [
          "items",
          "total",
          "page",
          "pageSize"
        ],
        "example": {
          "items": [],
          "total": 0,
          "page": 1,
          "pageSize": 500
        }
      },
      "ProjectInput": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 160
          },
          "description": {
            "type": "string",
            "maxLength": 10000,
            "default": ""
          },
          "ownerId": {
            "type": "string",
            "format": "uuid"
          },
          "memberIds": {
            "type": "array",
            "items": {
              "type": "string",
              "format": "uuid"
            }
          },
          "status": {
            "type": "string",
            "enum": [
              "planning",
              "active",
              "on_hold",
              "completed",
              "archived"
            ],
            "default": "planning"
          },
          "priority": {
            "type": "string",
            "enum": [
              "low",
              "medium",
              "high",
              "urgent"
            ],
            "default": "medium"
          },
          "startDate": {
            "type": "string",
            "nullable": true
          },
          "dueDate": {
            "type": "string",
            "nullable": true
          }
        },
        "required": [
          "name"
        ],
        "example": {
          "name": "Website redesign",
          "description": "Refresh the customer portal",
          "status": "active",
          "priority": "high",
          "memberIds": []
        }
      },
      "TaskInput": {
        "type": "object",
        "properties": {
          "projectId": {
            "type": "string",
            "format": "uuid"
          },
          "title": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "description": {
            "type": "string",
            "maxLength": 10000,
            "default": ""
          },
          "status": {
            "type": "string",
            "enum": [
              "backlog",
              "todo",
              "in_progress",
              "in_review",
              "done"
            ],
            "default": "todo"
          },
          "priority": {
            "type": "string",
            "enum": [
              "low",
              "medium",
              "high",
              "urgent"
            ],
            "default": "medium"
          },
          "assigneeId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "dueDate": {
            "type": "string",
            "nullable": true
          },
          "labels": {
            "type": "array",
            "maxItems": 20,
            "items": {
              "type": "string",
              "minLength": 1,
              "maxLength": 40
            }
          }
        },
        "required": [
          "projectId",
          "title"
        ],
        "example": {
          "projectId": "00000000-0000-4000-8000-000000000020",
          "title": "Add API documentation",
          "status": "todo",
          "priority": "high",
          "labels": [
            "assessment-13"
          ]
        }
      },
      "WorkflowRule": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "name": {
            "type": "string"
          },
          "triggerEvent": {
            "type": "string"
          },
          "action": {
            "type": "string"
          },
          "enabled": {
            "type": "boolean"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          },
          "latestRun": {
            "type": "object",
            "nullable": true
          }
        },
        "required": [
          "id",
          "name",
          "triggerEvent",
          "action",
          "enabled",
          "createdAt",
          "updatedAt",
          "latestRun"
        ]
      },
      "WebhookEvent": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200,
            "pattern": "^[A-Za-z0-9._:-]+$"
          },
          "type": {
            "type": "string",
            "minLength": 1,
            "maxLength": 160,
            "pattern": "^[A-Za-z0-9._:-]+$"
          }
        },
        "required": [
          "id",
          "type"
        ],
        "additionalProperties": true,
        "example": {
          "id": "evt_12345",
          "type": "project.updated",
          "data": {
            "projectId": "00000000-0000-4000-8000-000000000020"
          }
        }
      },
      "WebhookReceipt": {
        "type": "object",
        "properties": {
          "received": {
            "type": "boolean",
            "example": true
          },
          "duplicate": {
            "type": "boolean",
            "example": false
          },
          "eventId": {
            "type": "string",
            "example": "evt_12345"
          }
        },
        "required": [
          "received",
          "duplicate",
          "eventId"
        ]
      }
    },
    "responses": {
      "BadRequest": {
        "description": "The request is malformed or failed input validation.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request validation failed.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "Unauthorized": {
        "description": "Authentication is missing, invalid or expired.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "AUTH_REQUIRED",
                "message": "Authentication is missing, invalid or expired.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "Forbidden": {
        "description": "The authenticated user is not allowed to perform this operation.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "TASK_FORBIDDEN",
                "message": "Your workspace role does not allow this operation.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "NotFound": {
        "description": "The requested resource does not exist in the current workspace.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "TASK_NOT_FOUND",
                "message": "The requested task was not found in this workspace.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "Conflict": {
        "description": "The operation conflicts with an existing resource or concurrent update.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "TASK_VERSION_CONFLICT",
                "message": "This task was changed by someone else.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "PayloadTooLarge": {
        "description": "The request exceeds the configured request or dataset size limit.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "FILE_TOO_LARGE",
                "message": "The uploaded file exceeds the configured size limit.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "UnsupportedMediaType": {
        "description": "The request content type or uploaded file type is not allowed.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "FILE_TYPE_NOT_ALLOWED",
                "message": "This file type is not allowed.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "UnprocessableEntity": {
        "description": "A semantic validation or domain boundary was rejected.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "INVALID_DATE",
                "message": "Provide a valid date value.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "ServiceUnavailable": {
        "description": "A required dependency or integration is unavailable.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "ANALYTICS_UNAVAILABLE",
                "message": "The analytics service is temporarily unavailable.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "InternalError": {
        "description": "Unexpected server error. Details are logged server-side; stack traces are not returned.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "Gone": {
        "description": "The invitation or token is expired, revoked, consumed or otherwise no longer valid.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "INVITATION_EXPIRED",
                "message": "This invitation has expired or was revoked.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      },
      "PreconditionRequired": {
        "description": "A current task version is required. Send the version value from the task response in the If-Match header.",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ApiErrorEnvelope"
            },
            "example": {
              "error": {
                "code": "VERSION_REQUIRED",
                "message": "Send the task version in the If-Match header.",
                "requestId": "req_01JABC123"
              }
            }
          }
        }
      }
    },
    "securitySchemes": {
      "BearerAuth": {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "JWT",
        "description": "Short-lived access JWT returned by registration, login, workspace selection and refresh."
      },
      "RefreshCookie": {
        "type": "apiKey",
        "in": "cookie",
        "name": "worksphere_refresh",
        "description": "HttpOnly refresh cookie set by authentication endpoints. Browser clients send it automatically; JavaScript cannot read it."
      },
      "WebhookSignature": {
        "type": "apiKey",
        "in": "header",
        "name": "x-worksphere-signature",
        "description": "HMAC-SHA256 hex digest of the exact raw JSON body, using INBOUND_WEBHOOK_SECRET."
      }
    }
  },
  "x-rate-limit-policy": {
    "enforced": false,
    "description": "No application-level rate quota is implemented in the current Express service. Apply gateway/edge rate limiting for production traffic; do not assume a fixed quota or Retry-After response."
  },
  "x-request-size-limits": {
    "jsonBody": "1 MiB",
    "webhookJsonBody": "256 KiB",
    "fileUploadDefault": "25 MiB (MAX_UPLOAD_BYTES; configurable up to 50 MiB)"
  },
  "x-api-versioning": {
    "strategy": "URI path prefix",
    "currentVersion": "1.0.0",
    "currentPrefix": "/api/v1",
    "guidance": "Introduce a new versioned path prefix for breaking contract changes."
  }
} as const;
