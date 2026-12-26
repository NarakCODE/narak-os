import { useState } from 'react';
import { BuildingsIcon, CaretUpDownIcon, CheckIcon, PlusIcon } from '@phosphor-icons/react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu';
import { CreateWorkspaceForm } from '@/components/CreateWorkspaceForm';
import { cn } from '@/lib/utils';
import { useSessionQuery, useSwitchWorkspace, useWorkspace } from '@/lib/workspace-context';

export function WorkspaceSwitcher({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const current = useWorkspace();
  const workspaces = useSessionQuery().data?.workspaces ?? [current];
  const switchWorkspace = useSwitchWorkspace();
  const [creating, setCreating] = useState(false);

  return (
    <>
      <Menu>
        <MenuTrigger
          aria-label={`Switch workspace. Current: ${current.name}`}
          title={collapsed ? current.name : undefined}
          className={cn(
            'flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent text-sm font-medium text-foreground outline-none select-none transition-[background-color] duration-150 ease-[var(--ease-out)] hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/30 aria-expanded:bg-sidebar-accent',
            collapsed ? 'justify-center px-0' : 'ps-3 pe-2',
          )}
        >
          <BuildingsIcon className="size-4 shrink-0" weight="duotone" aria-hidden="true" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 truncate text-start">{current.name}</span>
              <CaretUpDownIcon
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </>
          )}
        </MenuTrigger>
        <MenuContent aria-label="Workspaces">
          <MenuRadioGroup
            aria-label="Your workspaces"
            value={current.id}
            onValueChange={(id) => {
              const target = workspaces.find((w) => w.id === id);
              if (!target || target.id === current.id) return;
              onNavigate?.();
              switchWorkspace(target);
            }}
          >
            {workspaces.map((w) => (
              <MenuRadioItem key={w.id} value={w.id} label={w.name} closeOnSelect>
                <span className="min-w-0 flex-1 truncate">{w.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground capitalize">{w.role}</span>
                <span className="flex size-4 shrink-0 items-center">
                  <MenuItemIndicator>
                    <CheckIcon aria-hidden="true" />
                  </MenuItemIndicator>
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          <MenuSeparator />
          <MenuItem onSelect={() => setCreating(true)}>
            <PlusIcon aria-hidden="true" />
            Create workspace
          </MenuItem>
        </MenuContent>
      </Menu>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
            <DialogDescription>
              Projects, tasks, notes, and members stay separate from your other workspaces.
            </DialogDescription>
          </DialogHeader>
          <CreateWorkspaceForm
            onCreated={() => {
              setCreating(false);
              onNavigate?.();
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
