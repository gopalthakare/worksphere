import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="max-w-sm text-center">
        <p className="text-sm text-ink-3">Error 404</p>
        <h1 className="mt-1 text-xl font-semibold">This page doesn’t exist</h1>
        <p className="mt-2 text-ink-2">The link may be wrong, or the module is scheduled for the next delivery pass.</p>
        <Link href="/dashboard" className={buttonClass({ className: "mt-5" })}>Back to overview</Link>
      </div>
    </main>
  );
}
