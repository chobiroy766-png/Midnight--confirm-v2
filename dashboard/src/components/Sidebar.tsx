'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { Activity, LayoutDashboard, LayoutPanelTop, Settings, Shield, Star, Ticket, Users } from 'lucide-react';

const items = [
  { href: '', label: 'Overview', icon: LayoutDashboard, admin: false },
  { href: '/panels', label: 'Ticket Panels', icon: LayoutPanelTop, admin: true },
  { href: '/tickets', label: 'Tickets', icon: Ticket, admin: false },
  { href: '/vouches', label: 'Vouches', icon: Star, admin: false },
  { href: '/staff', label: 'Staff', icon: Users, admin: true },
  { href: '/ticket-settings', label: 'Ticket Settings', icon: Shield, admin: true },
  { href: '/settings', label: 'Server Settings', icon: Settings, admin: true },
  { href: '/logs', label: 'Activity Logs', icon: Activity, admin: true },
];

export function Sidebar({ guildId, level }: { guildId: string; level: 'staff' | 'admin' }) {
  const path = usePathname();
  const base = `/dashboard/${guildId}`;
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {items
        .filter((i) => !i.admin || level === 'admin')
        .map((i) => {
          const href = base + i.href;
          const active = i.href === '' ? path === base : path.startsWith(href);
          const Icon = i.icon;
          return (
            <Link
              key={i.href}
              href={href}
              className={clsx(
                'flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-sm transition',
                active ? 'bg-brand/15 text-white shadow-[inset_2px_0_0_#9d4edd]' : 'text-slate-400 hover:bg-white/5 hover:text-white',
              )}
            >
              <Icon size={16} />
              {i.label}
            </Link>
          );
        })}
    </nav>
  );
}
