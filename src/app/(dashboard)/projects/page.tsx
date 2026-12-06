import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ProjectsView } from "@/features/projects/projects-view";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <>
      <PageHeader title="Projects" description="Everything your role can see in the selected workspace." />
      <ProjectsView />
    </>
  );
}
