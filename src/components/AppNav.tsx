"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  ClipboardCheck,
  FileText,
  Home,
  Plus,
  Receipt,
  Settings,
  Users,
  FolderKanban,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBusiness } from "@/components/providers";

type Item = { href: string; label: string; icon: LucideIcon };

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNav() {
  const pathname = usePathname();
  const { name, projectLabelPlural } = useBusiness();

  const items: Item[] = [
    { href: "/", label: "Home", icon: Home },
    { href: "/transactions", label: "Payments", icon: Receipt },
    { href: "/sites", label: projectLabelPlural, icon: FolderKanban },
    { href: "/people", label: "People", icon: Users },
    { href: "/review", label: "Needs review", icon: ClipboardCheck },
    { href: "/daily", label: "Daily", icon: CalendarDays },
    { href: "/reports", label: "Reports", icon: FileText },
    { href: "/settings", label: "Settings", icon: Settings },
  ];
  const mobileLeft = items.slice(0, 2);
  const mobileRight = items.slice(2, 4);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r bg-background md:flex">
        <div className="px-5 py-5">
          <div className="text-lg font-semibold tracking-tight">PayTrail</div>
          <div className="truncate text-xs text-muted-foreground">{name}</div>
        </div>
        <div className="px-3">
          <Link
            href="/add"
            className="flex h-10 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" aria-hidden /> Add payment
          </Link>
        </div>
        <nav className="mt-4 flex-1 space-y-1 px-3" aria-label="Main">
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(pathname, href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                isActive(pathname, href) && "bg-muted text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b bg-background px-4 md:hidden">
        <span className="truncate text-sm font-semibold">{name}</span>
        <div className="flex items-center gap-1">
          {[
            { href: "/review", label: "Needs review", icon: ClipboardCheck },
            { href: "/daily", label: "Daily", icon: CalendarDays },
            { href: "/reports", label: "Reports", icon: FileText },
            { href: "/settings", label: "Settings", icon: Settings },
          ].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={isActive(pathname, href) ? "page" : undefined}
              className={cn(
                "rounded-md p-1.5 text-muted-foreground hover:bg-muted",
                isActive(pathname, href) && "bg-muted text-foreground",
              )}
            >
              <Icon className="size-5" aria-hidden />
            </Link>
          ))}
        </div>
      </header>

      {/* Mobile bottom nav with centre + */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {mobileLeft.map((item) => (
          <MobileItem key={item.href} item={item} active={isActive(pathname, item.href)} />
        ))}
        <div className="relative flex items-start justify-center">
          <Link
            href="/add"
            aria-label="Add payment"
            className="absolute -top-5 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background"
          >
            <Plus className="size-7" aria-hidden />
          </Link>
        </div>
        {mobileRight.map((item) => (
          <MobileItem key={item.href} item={item} active={isActive(pathname, item.href)} />
        ))}
      </nav>
    </>
  );
}

function MobileItem({ item, active }: { item: Item; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground",
        active && "text-foreground",
      )}
    >
      <Icon className="size-5" aria-hidden />
      <span className="max-w-full truncate px-1">{item.label}</span>
    </Link>
  );
}
