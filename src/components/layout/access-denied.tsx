import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export function AccessDenied() {
  return (
    <div role="alert" className="mx-auto mt-16 max-w-sm text-center">
      <ShieldAlert className="mx-auto size-8 text-ink-3" aria-hidden />
      <h1 className="mt-3 text-lg font-semibold">You don’t have access to this page</h1>
      <p className="mt-1 text-ink-2">Your current role can’t open this area. Your current workspace role cannot open this area. Return to the overview or contact a workspace owner.</p>
      <Link href="/dashboard" className={buttonClass({ className: "mt-4" })}>Back to overview</Link>
    </div>
  );
}
