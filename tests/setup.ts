process.env.NEXT_PUBLIC_USE_MOCK = "true";

import "@testing-library/jest-dom";

jest.mock("next/navigation", () => {
  const push = jest.fn();
  const replace = jest.fn();
  return {
    __esModule: true,
    __mocks: { push, replace },
    useRouter: () => ({ push, replace }),
    usePathname: () => (globalThis as { __pathname?: string }).__pathname ?? "/dashboard",
    useSearchParams: () => new URLSearchParams(),
  };
});

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  (globalThis as { __pathname?: string }).__pathname = "/dashboard";
});
