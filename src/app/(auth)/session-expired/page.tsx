import { Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/forms/auth-shell";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Session expired" };

export default function SessionExpiredPage() {
  return (
    <AuthShell title="Your session expired" subtitle="For your security you were signed out. Sign in again to pick up where you left off.">
      <div className="rounded-md border border-line p-4 text-sm text-ink-2">
        <Clock className="mb-2 size-5 text-ink-3" aria-hidden />
        With a real backend this appears when the refresh token is expired or the session was revoked.
      </div>
      <Link href="/login" className={buttonClass({ className: "mt-4 w-full" })}>Sign in again</Link>
    </AuthShell>
  );
}
