import { ListFilterIcon } from "lucide-react";
import { msg, T, useGT, useMessages } from "gt-react";

import { cn } from "~/lib/utils";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "../ui/menu";
import {
  isThreadFilterActive,
  NO_THREAD_FILTER,
  THREAD_EXECUTION_STATES,
  type SidebarThreadFilter,
  type ThreadExecutionState,
} from "./projectRail.logic";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";

const ANY_VALUE = "any";
// An agent could be named "any"; the prefix keeps its value apart from the sentinel.
const AGENT_VALUE_PREFIX = "agent:";

const EXECUTION_STATE_LABEL = {
  running: msg({ context: "thread execution state" })`Running`,
  waiting: msg({ context: "thread execution state, waiting on the user" })`Waiting`,
  blocked: msg({ context: "thread execution state" })`Blocked`,
  failed: msg({ context: "thread execution state" })`Failed`,
  completed: msg({ context: "thread execution state" })`Completed`,
  idle: msg({ context: "thread execution state" })`Idle`,
} as const satisfies Record<ThreadExecutionState, unknown>;

const EXECUTION_STATE_DOT_CLASS_NAME = {
  running: "bg-info",
  waiting: "bg-warning",
  blocked: "bg-sidebar-muted-foreground",
  failed: "bg-error",
  completed: "bg-success",
  idle: "bg-sidebar-muted-foreground/40",
} as const satisfies Record<ThreadExecutionState, string>;

function isExecutionState(value: unknown): value is ThreadExecutionState {
  return THREAD_EXECUTION_STATES.some((state) => state === value);
}

/** Narrows the thread list to one execution state, one agent, or both. */
export function SidebarThreadFilterMenu(props: {
  filter: SidebarThreadFilter;
  agents: readonly string[];
  onChange: (filter: SidebarThreadFilter) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { filter } = props;
  const active = isThreadFilterActive(filter);
  return (
    <Menu>
      <MenuTrigger
        render={
          <SidebarHeaderIconButton
            data-testid="sidebar-thread-filter"
            label={active ? gt`Filter threads (active)` : gt`Filter threads`}
          />
        }
      >
        <ListFilterIcon />
        {active ? (
          <span
            aria-hidden
            className="absolute top-1 right-1 size-1.5 rounded-full bg-primary ring-2 ring-sidebar"
          />
        ) : null}
      </MenuTrigger>
      <MenuPopup align="end" className="min-w-44">
        <MenuGroup>
          <MenuGroupLabel>
            <T>Status</T>
          </MenuGroupLabel>
          <MenuRadioGroup
            value={filter.state ?? ANY_VALUE}
            onValueChange={(value) =>
              props.onChange({ ...filter, state: isExecutionState(value) ? value : null })
            }
          >
            <MenuRadioItem value={ANY_VALUE}>
              <T>Any status</T>
            </MenuRadioItem>
            {THREAD_EXECUTION_STATES.map((state) => (
              <MenuRadioItem key={state} value={state}>
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      EXECUTION_STATE_DOT_CLASS_NAME[state],
                    )}
                  />
                  <span className="min-w-0 truncate">{m(EXECUTION_STATE_LABEL[state])}</span>
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        {props.agents.length > 1 || filter.agent !== null ? (
          <>
            <MenuSeparator />
            <MenuGroup>
              <MenuGroupLabel>
                <T>Agent</T>
              </MenuGroupLabel>
              <MenuRadioGroup
                value={filter.agent === null ? ANY_VALUE : `${AGENT_VALUE_PREFIX}${filter.agent}`}
                onValueChange={(value) =>
                  props.onChange({
                    ...filter,
                    agent:
                      typeof value === "string" && value.startsWith(AGENT_VALUE_PREFIX)
                        ? value.slice(AGENT_VALUE_PREFIX.length)
                        : null,
                  })
                }
              >
                <MenuRadioItem value={ANY_VALUE}>
                  <T>Any agent</T>
                </MenuRadioItem>
                {props.agents.map((agent) => (
                  <MenuRadioItem key={agent} value={`${AGENT_VALUE_PREFIX}${agent}`}>
                    <span className="min-w-0 truncate">{agent}</span>
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuGroup>
          </>
        ) : null}
        {active ? (
          <>
            <MenuSeparator />
            <MenuItem onClick={() => props.onChange(NO_THREAD_FILTER)}>
              <T>Clear filters</T>
            </MenuItem>
          </>
        ) : null}
      </MenuPopup>
    </Menu>
  );
}
