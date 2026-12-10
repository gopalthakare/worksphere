// Test-only defaults for API modules that validate configuration at import time.
// These values must never be used by a deployed application.
process.env.NODE_ENV ||= 'test';
process.env.DATABASE_URL ||= 'postgresql://worksphere_test:worksphere_test@127.0.0.1:5432/worksphere_test';
process.env.JWT_ACCESS_SECRET ||= 'worksphere-test-only-secret-not-for-production-32';
process.env.APP_BASE_URL ||= 'http://localhost:3000';
