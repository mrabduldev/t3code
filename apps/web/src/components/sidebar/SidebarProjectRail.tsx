import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import type { ContextMenuSource } from "@t3tools/contracts";
import {
  LayoutGridIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PinIcon,
  PlusIcon,
} from "lucide-react";
import { msg, useGT, useMessages } from "gt-react";
import {
  memo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { contextMenuSourceOf } from "../../contextMenuSource";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useUiStateStore } from "../../uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { ProjectFavicon } from "../ProjectFavicon";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  projectRailActivityOf,
  summarizeProjectRailActivity,
  type ProjectRailActivity,
  type ProjectRailDot,
} from "./projectRail.logic";

const PROJECT_RAIL_DRAG_TYPE = "application/x-t3-project-rail";

const RAIL_DOT_CLASS_NAME = {
  attention: "bg-warning",
  failed: "bg-error",
  unread: "bg-success",
  working: "bg-info",
} as const satisfies Record<ProjectRailDot, string>;

const RAIL_DOT_LABEL = {
  attention: msg({ context: "project status, read after its name" })`, needs you`,
  failed: msg({ context: "project status, read after its name" })`, failed`,
  unread: msg({ context: "project status, read after its name" })`, done`,
  working: msg({ context: "project status, read after its name" })`, working`,
} as const;

const RAIL_ROW_CLASS_NAME =
  "group/rail-row relative flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-(--control-radius) px-1.5 text-left text-sm text-sidebar-muted-foreground outline-none transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=true]:bg-sidebar-row-active aria-[current=true]:text-sidebar-foreground light:aria-[current=true]:ring-1 light:aria-[current=true]:ring-inset light:aria-[current=true]:ring-sidebar-border/70 data-rail-drop-over:bg-sidebar-row-hover data-rail-drop-over:ring-1 data-rail-drop-over:ring-inset data-rail-drop-over:ring-primary/70 [&[draggable=true]]:cursor-grab";

function railSection(group: SidebarProjectSnapshot) {
  return group.pinned ? "pinned" : "open";
}

function ProjectRailRenameInput(props: {
  initialTitle: string;
  onCommit: (title: string) => void;
  onCancel: () => void;
}) {
  const gt = useGT();
  const [title, setTitle] = useState(props.initialTitle);
  // Enter and Escape blur the input as it unmounts; that blur must not commit again.
  const settledRef = useRef(false);
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      settledRef.current = true;
      props.onCommit(title);
    } else if (event.key === "Escape") {
      event.preventDefault();
      settledRef.current = true;
      props.onCancel();
    }
  };
  return (
    <input
      autoFocus
      value={title}
      dir="auto"
      aria-label={gt`Project name`}
      onChange={(event) => setTitle(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={handleKeyDown}
      onBlur={() => {
        if (!settledRef.current) props.onCommit(title);
      }}
      className="h-6 min-w-0 flex-1 rounded-sm bg-card px-1 text-sm font-medium text-card-foreground outline-none ring-1 ring-inset ring-input focus:ring-foreground"
    />
  );
}

const ProjectRailRow = memo(function ProjectRailRow(props: {
  group: SidebarProjectSnapshot;
  activity: ProjectRailActivity;
  expanded: boolean;
  selected: boolean;
  renaming: boolean;
  draggedProject: SidebarProjectSnapshot | undefined;
  onDragProject: (key: string | null) => void;
  onDropProject: (group: SidebarProjectSnapshot) => void;
  onSelect: (group: SidebarProjectSnapshot, additive: boolean) => void;
  onRenameCommit: (group: SidebarProjectSnapshot, title: string) => void;
  onRenameCancel: () => void;
  onContextMenu: (
    group: SidebarProjectSnapshot,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { group, activity, expanded, selected } = props;
  const [dragOver, setDragOver] = useState(false);
  const canDrop =
    props.draggedProject !== undefined &&
    props.draggedProject !== group &&
    railSection(props.draggedProject) === railSection(group);
  if (dragOver && !canDrop) setDragOver(false);
  const icon = (
    <span className="relative flex size-5 shrink-0 items-center justify-center">
      <ProjectFavicon
        project={group}
        fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
        className="pointer-events-none size-4.5 shrink-0"
        defer
      />
      {activity.dot ? (
        <span
          className={cn(
            "absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-sidebar",
            RAIL_DOT_CLASS_NAME[activity.dot],
            activity.dot === "working" && "motion-safe:animate-status-pulse",
          )}
        >
          <span className="sr-only">{m(RAIL_DOT_LABEL[activity.dot])}</span>
        </span>
      ) : null}
    </span>
  );
  if (props.renaming && expanded) {
    return (
      <li className="list-none">
        <div className={cn(RAIL_ROW_CLASS_NAME, "cursor-default hover:bg-transparent")}>
          {icon}
          <ProjectRailRenameInput
            initialTitle={group.displayName}
            onCommit={(title) => props.onRenameCommit(group, title)}
            onCancel={props.onRenameCancel}
          />
        </div>
      </li>
    );
  }
  const runningLabel =
    activity.running > 0 ? gt`${{ count: activity.running }} running` : undefined;
  return (
    <li className="list-none">
      <SharedTooltipTrigger
        render={
          <button
            type="button"
            data-testid="sidebar-project-rail-item"
            data-project-rail-item={group.projectKey}
            aria-current={selected ? "true" : undefined}
            aria-label={expanded ? undefined : group.displayName}
            draggable
            data-rail-drop-over={dragOver ? "" : undefined}
            onDragStart={(event) => {
              event.dataTransfer.setData(PROJECT_RAIL_DRAG_TYPE, "");
              event.dataTransfer.effectAllowed = "move";
              props.onDragProject(group.projectKey);
            }}
            onDragEnd={() => props.onDragProject(null)}
            onDragOver={(event) => {
              if (!canDrop || !event.dataTransfer.types.includes(PROJECT_RAIL_DRAG_TYPE)) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setDragOver(true);
            }}
            onDragLeave={(event) => {
              if (
                event.relatedTarget instanceof Node &&
                event.currentTarget.contains(event.relatedTarget)
              )
                return;
              setDragOver(false);
            }}
            onDrop={(event) => {
              if (!canDrop || !event.dataTransfer.types.includes(PROJECT_RAIL_DRAG_TYPE)) return;
              event.preventDefault();
              setDragOver(false);
              props.onDropProject(group);
            }}
            onClick={(event: ReactMouseEvent<HTMLButtonElement>) =>
              props.onSelect(group, event.metaKey || event.ctrlKey || event.shiftKey)
            }
            onContextMenu={(event) => {
              event.preventDefault();
              props.onContextMenu(
                group,
                { x: event.clientX, y: event.clientY },
                contextMenuSourceOf(event),
              );
            }}
            className={cn(RAIL_ROW_CLASS_NAME, !expanded && "justify-center px-0")}
          />
        }
        label={group.displayName}
        side="right"
        align="center"
        disabled={expanded}
      >
        {icon}
        {expanded ? (
          <>
            <span
              className="min-w-0 flex-1 truncate font-medium"
              dir={textDirection(group.displayName)}
            >
              {group.displayName}
            </span>
            {group.pinned ? (
              <PinIcon
                aria-label={gt`Pinned`}
                role="img"
                className="size-3 shrink-0 text-sidebar-muted-foreground"
              />
            ) : null}
            {runningLabel ? (
              <span
                aria-label={runningLabel}
                className="shrink-0 rounded-full bg-info/16 px-1.5 text-2xs leading-4 font-medium tabular-nums text-info-foreground"
              >
                {activity.running}
              </span>
            ) : null}
          </>
        ) : null}
      </SharedTooltipTrigger>
    </li>
  );
});

/**
 * The project column beside the thread list. Expanded it shows icons and names,
 * collapsed only icons. Selecting a project scopes the thread list to it, through
 * the same scope the project menu writes.
 */
export const SidebarProjectRail = memo(function SidebarProjectRail(props: {
  groups: readonly SidebarProjectSnapshot[];
  threads: readonly EnvironmentThreadShell[];
  projectScopeKeys: readonly string[];
  expanded: boolean;
  renamingProjectKey: string | null;
  draggedProject: SidebarProjectSnapshot | undefined;
  onDragProject: (key: string | null) => void;
  onDropProject: (group: SidebarProjectSnapshot) => void;
  onToggleExpanded: () => void;
  onSelectAll: () => void;
  onSelectProject: (group: SidebarProjectSnapshot, additive: boolean) => void;
  onRenameCommit: (group: SidebarProjectSnapshot, title: string) => void;
  onRenameCancel: () => void;
  onOpenAddProject: () => void;
  onContextMenu: (
    group: SidebarProjectSnapshot,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const gt = useGT();
  const { groups, expanded } = props;
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const activity = summarizeProjectRailActivity(groups, props.threads, (thread) =>
    resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
    ),
  );
  const allSelected = props.projectScopeKeys.length === 0;
  const toggleLabel = expanded ? gt`Collapse projects` : gt`Expand projects`;
  return (
    <div
      role="group"
      aria-label={gt`Projects`}
      data-testid="sidebar-project-rail"
      data-expanded={expanded ? "" : undefined}
      className="flex min-h-0 w-11 shrink-0 flex-col border-r border-sidebar-border/60 transition-[width] duration-150 ease-out motion-reduce:transition-none data-expanded:w-44"
    >
      <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-x-hidden overflow-y-auto px-1.5 pt-0.5 pb-1 [scrollbar-width:none]">
        <li className="list-none">
          <SharedTooltipTrigger
            render={
              <button
                type="button"
                data-testid="sidebar-project-rail-all"
                aria-current={allSelected ? "true" : undefined}
                aria-label={expanded ? undefined : gt`All projects`}
                onClick={props.onSelectAll}
                className={cn(RAIL_ROW_CLASS_NAME, !expanded && "justify-center px-0")}
              />
            }
            label={gt`All projects`}
            side="right"
            align="center"
            disabled={expanded}
          >
            <span className="flex size-5 shrink-0 items-center justify-center">
              <LayoutGridIcon aria-hidden className="size-4" />
            </span>
            {expanded ? (
              <span className="min-w-0 flex-1 truncate font-medium">{gt`All projects`}</span>
            ) : null}
          </SharedTooltipTrigger>
        </li>
        {groups.map((group) => (
          <ProjectRailRow
            key={group.projectKey}
            group={group}
            activity={projectRailActivityOf(activity, group.projectKey)}
            expanded={expanded}
            selected={props.projectScopeKeys.includes(group.projectKey)}
            renaming={props.renamingProjectKey === group.projectKey}
            draggedProject={props.draggedProject}
            onDragProject={props.onDragProject}
            onDropProject={props.onDropProject}
            onSelect={props.onSelectProject}
            onRenameCommit={props.onRenameCommit}
            onRenameCancel={props.onRenameCancel}
            onContextMenu={props.onContextMenu}
          />
        ))}
      </ul>
      <div
        className={cn(
          "flex shrink-0 items-center gap-0.5 px-1.5 pb-1.5",
          expanded ? "flex-row justify-between" : "flex-col",
        )}
      >
        <SharedTooltipTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost-muted"
              data-testid="sidebar-project-rail-add"
              aria-label={gt`Add project`}
              onClick={props.onOpenAddProject}
            />
          }
          label={gt`Add project`}
          side="right"
        >
          <PlusIcon aria-hidden />
        </SharedTooltipTrigger>
        <SharedTooltipTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost-muted"
              data-testid="sidebar-project-rail-toggle"
              aria-label={toggleLabel}
              aria-expanded={expanded}
              onClick={props.onToggleExpanded}
            />
          }
          label={toggleLabel}
          side="right"
        >
          {expanded ? <PanelLeftCloseIcon aria-hidden /> : <PanelLeftOpenIcon aria-hidden />}
        </SharedTooltipTrigger>
      </div>
    </div>
  );
});
