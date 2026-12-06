import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { TeamDirectory } from "@/features/team/team-directory";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <>
      <PageHeader title="Team" description="People in the selected workspace." />
      <TeamDirectory />
    </>
  );
}
