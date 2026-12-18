import appCss from "../../index.css?inline";
import { selectProjectGroupingSettings } from "@t3tools/client-runtime/state/project-grouping";
import { DEFAULT_CLIENT_SETTINGS, EnvironmentId, ProjectId } from "@t3tools/contracts";
import { useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import {
  buildSidebarProjectSnapshots,
  type SidebarProjectSnapshot,
} from "../../sidebarProjectGrouping";
import type { Project } from "../../types";
import { SharedTooltipProvider } from "../ui/shared-tooltip";
import { SidebarProjectRail } from "./SidebarProjectRail";

function project(id: string, emoji: string): Project {
  return {
    id: ProjectId.make(id),
    environmentId: EnvironmentId.make("local"),
    title: id,
    workspaceRoot: `/projects/${id}`,
    repositoryIdentity: null,
    defaultModelSelection: null,
    projectIcon: { kind: "emoji", emoji },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    scripts: [],
  };
}

function Harness(props: {
  groups: readonly SidebarProjectSnapshot[];
  onOpenAddProject: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [scope, setScope] = useState<readonly string[]>([]);
  return (
    <SharedTooltipProvider>
      <div className="flex h-96 w-80 bg-sidebar text-sidebar-foreground">
        <SidebarProjectRail
          groups={props.groups}
          threads={[]}
          projectScopeKeys={scope}
          expanded={expanded}
          renamingProjectKey={null}
          draggedProject={undefined}
          onDragProject={() => {}}
          onDropProject={() => {}}
          onToggleExpanded={() => setExpanded((current) => !current)}
          onSelectAll={() => setScope([])}
          onSelectProject={(group, additive) =>
            setScope(additive ? [...scope, group.projectKey] : [group.projectKey])
          }
          onRenameCommit={() => {}}
          onRenameCancel={() => {}}
          onOpenAddProject={props.onOpenAddProject}
          onContextMenu={() => {}}
        />
      </div>
    </SharedTooltipProvider>
  );
}

it("selects a project, then expands to show names", async () => {
  using stack = new DisposableStack();
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  stack.defer(() => style.remove());
  const groups = buildSidebarProjectSnapshots({
    projects: [project("web", "🌐"), project("api", "⚙️"), project("docs", "📚")],
    settings: selectProjectGroupingSettings(DEFAULT_CLIENT_SETTINGS),
    primaryEnvironmentId: EnvironmentId.make("local"),
    resolveEnvironmentLabel: () => null,
  });
  const openAddProject = vi.fn();

  await using screen = await render(
    <Harness groups={groups} onOpenAddProject={openAddProject} />,
  );

  const all = screen.getByRole("button", { name: "All projects" });
  const api = screen.getByRole("button", { name: "api" });
  await expect.element(all).toHaveAttribute("aria-current", "true");
  await expect.element(api).not.toHaveAttribute("aria-current");
  await page.screenshot({ path: "./__screenshots__/project-rail-collapsed.png" });

  await userEvent.click(api);
  await expect.element(api).toHaveAttribute("aria-current", "true");
  await expect.element(all).not.toHaveAttribute("aria-current");

  await userEvent.click(screen.getByRole("button", { name: "Add project" }));
  expect(openAddProject).toHaveBeenCalledOnce();

  await userEvent.click(screen.getByRole("button", { name: "Expand projects" }));
  await expect.element(screen.getByText("docs")).toBeVisible();
  await expect
    .element(screen.getByRole("button", { name: "Collapse projects" }))
    .toHaveAttribute("aria-expanded", "true");
  await page.screenshot({ path: "./__screenshots__/project-rail-expanded.png" });
});
