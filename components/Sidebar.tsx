'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import {
  LayoutDashboard, PlusCircle, History,
  ChevronRight, Menu, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ThemeToggle } from '@/components/ThemeToggle'
import { useSidebar } from '@/context/SidebarContext'

const navItems = [
  { href: '/',          label: 'Dashboard',    icon: LayoutDashboard },
  { href: '/nova-obra', label: 'Nova Previsão', icon: PlusCircle },
  { href: '/historico', label: 'Histórico',     icon: History },
]

export default function Sidebar() {
  const pathname           = usePathname()
  const { resolvedTheme }  = useTheme()
  const { collapsed, setCollapsed } = useSidebar()
  const [mounted,    setMounted]    = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => setMounted(true), [])

  const dark = !mounted || resolvedTheme === 'dark'

  // ── Tokens por tema ───────────────────────────────────────────────
  const sideBg     = dark ? 'bg-[#0F172A]'   : 'bg-white'
  const sideBorder = dark ? 'border-white/5' : 'border-slate-200'
  const divider    = dark ? 'border-white/5' : 'border-slate-100'
  const logoTitle  = dark ? 'text-white'      : 'text-slate-900'
  const logoSub    = dark ? 'text-orange-400' : 'text-orange-500'
  const navActive  = dark
    ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30'
    : 'bg-orange-50    text-orange-600 border border-orange-200'
  const navIdle = dark
    ? 'text-slate-400 hover:text-white    hover:bg-white/5'
    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
  const iconActive = dark ? 'text-orange-400' : 'text-orange-500'
  const iconIdle   = dark
    ? 'text-slate-500 group-hover:text-white'
    : 'text-slate-400 group-hover:text-slate-900'
  const footBtn = dark
    ? 'text-slate-400 hover:text-white    hover:bg-white/5'
    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'

  return (
    <>
      {/* Mobile toggle */}
      <button
        className="fixed top-4 left-4 z-50 md:hidden bg-orange-500 text-white p-2 rounded-lg shadow-lg btn-press"
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        {mobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Overlay mobile */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden animate-fade-in"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed left-0 top-0 h-full z-40 flex flex-col border-r',
          'transition-[width,transform] duration-300 sidebar-transition',
          sideBg, sideBorder,
          collapsed ? 'w-16' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
        {/* Logo */}
        <div className={cn('flex items-center gap-3 px-4 py-5 border-b', divider)}>
          <div className="flex-shrink-0 w-9 h-9 rounded-xl overflow-hidden flex items-center justify-center shadow-sm animate-float">
            <Image
              src="/image/icon.png" alt="previobra ia"
              width={36} height={36} className="object-cover"
              onError={e => { e.currentTarget.style.display = 'none' }}
            />
          </div>
          {!collapsed && (
            <div className="animate-fade-in min-w-0">
              <p className={cn('font-bold text-sm leading-tight sidebar-transition', logoTitle)}>
                PreviObra
              </p>
              <p className={cn('font-bold text-[10px] uppercase tracking-widest sidebar-transition', logoSub)}>
                IA
              </p>
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 px-2 py-4 space-y-0.5 overflow-y-auto">
          {navItems.map(({ href, label, icon: Icon }, i) => {
            const active = pathname === href
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                style={{ animationDelay: `${i * 60}ms` }}
                className={cn(
                  'relative animate-slide-in flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group btn-press',
                  active ? navActive : navIdle
                )}
              >
                <Icon
                  size={20}
                  className={cn('flex-shrink-0 transition-colors duration-200',
                    active ? iconActive : iconIdle
                  )}
                />
                {!collapsed && (
                  <span className="text-sm font-medium truncate sidebar-transition">{label}</span>
                )}
                {active && collapsed && (
                  <span className="absolute left-0.5 top-1/2 -translate-y-1/2 w-1 h-6 bg-orange-500 rounded-full" />
                )}
              </Link>
            )
          })}
        </nav>

        {/* Footer */}
        <div className={cn('px-2 py-3 border-t space-y-1', divider)}>
          <ThemeToggle collapsed={collapsed} dark={dark} />

          <button
            onClick={() => setCollapsed(!collapsed)}
            className={cn(
              'hidden md:flex w-full items-center justify-center gap-2 px-3 py-2 rounded-xl transition-all btn-press',
              footBtn
            )}
          >
            <span
              className="transition-transform duration-300"
              style={{ transform: collapsed ? 'rotate(0deg)' : 'rotate(180deg)' }}
            >
              <ChevronRight size={18} />
            </span>
            {!collapsed && <span className="text-xs sidebar-transition">Recolher</span>}
          </button>
        </div>
      </aside>
    </>
  )
}
