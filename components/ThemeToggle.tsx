'use client'

import { useTheme } from 'next-themes'
import { Sun, Moon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

interface ThemeToggleProps {
  collapsed?: boolean
  dark?: boolean  // recebe do Sidebar para evitar flash
}

export function ThemeToggle({ collapsed, dark = true }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [spinning, setSpinning] = useState(false)

  useEffect(() => setMounted(true), [])
  if (!mounted) return <div className="h-9" />

  const isDark = theme === 'dark'

  const handleToggle = () => {
    setSpinning(true)
    setTheme(isDark ? 'light' : 'dark')
    setTimeout(() => setSpinning(false), 500)
  }

  const btnCls = dark
    ? 'text-slate-400 hover:text-white hover:bg-white/5'
    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'

  return (
    <button
      onClick={handleToggle}
      title={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
      className={cn(
        'w-full flex items-center gap-2 px-3 py-2 rounded-xl transition-all sidebar-transition btn-press',
        btnCls
      )}
    >
      <span className={cn('flex-shrink-0 transition-transform duration-300', spinning && 'animate-spin-once')}>
        {isDark
          ? <Sun  size={18} className="text-yellow-400" />
          : <Moon size={18} className="text-slate-500"  />
        }
      </span>
      {!collapsed && (
        <span className={cn('text-xs sidebar-transition', dark ? 'text-slate-400' : 'text-slate-500')}>
          {isDark ? 'Modo Claro' : 'Modo Escuro'}
        </span>
      )}
    </button>
  )
}
