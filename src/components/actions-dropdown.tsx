"use client";

import { EllipsisVertical, Eye, PencilIcon, TrashIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DeleteModal } from "@/components/delete-modal";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export type ActionRoute = {
  label: string;
  /** get: a page link. put/delete: an API route called with that method. action: run onClick. */
  method: "get" | "put" | "delete" | "action";
  route?: string;
  onClick?: () => void;
  /** Confirmation text for delete. */
  message?: string;
  /** false hides the item (e.g. a permission check). */
  role?: boolean;
  icon?: ReactNode;
};

type Props = {
  routes?: ActionRoute[];
  icon?: ReactNode;
  side?: "left" | "right" | "top" | "bottom";
  align?: "center" | "start" | "end";
  className?: string;
};

/** One "⋮" menu for a row with two or more actions. */
export function ActionsDropdown({
  routes = [],
  icon = <EllipsisVertical />,
  side = "left",
  align = "center",
  className,
}: Props) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<ActionRoute | null>(null);

  async function callApi(route: ActionRoute) {
    await apiFetch(route.route!, { method: route.method.toUpperCase() });
    router.refresh();
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label="Row actions"
              className="rounded-full"
            />
          }
        >
          {icon}
        </DropdownMenuTrigger>
        <DropdownMenuContent side={side} align={align} className={cn("min-w-36", className)}>
          <DropdownMenuGroup>
            {routes.map((route, index) => {
              if (route.role === false) return null;

              if (route.method === "get") {
                return (
                  <DropdownMenuItem
                    key={index}
                    render={<Link href={route.route!} />}
                  >
                    {route.icon ?? <Eye />}
                    {route.label}
                  </DropdownMenuItem>
                );
              }

              if (route.method === "delete") {
                return (
                  <DropdownMenuItem
                    key={index}
                    variant="destructive"
                    onClick={() => setDeleting(route)}
                  >
                    <TrashIcon />
                    {route.label}
                  </DropdownMenuItem>
                );
              }

              return (
                <DropdownMenuItem
                  key={index}
                  onClick={() =>
                    route.method === "put" ? void callApi(route) : route.onClick?.()
                  }
                >
                  {route.icon ?? <PencilIcon />}
                  {route.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {deleting && (
        <DeleteModal
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          routePath={deleting.route!}
          message={deleting.message}
        />
      )}
    </>
  );
}
