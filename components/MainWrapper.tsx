'use client'

import { useSidebar } from '@/context/SidebarContext'

export default function MainWrapper({ children }: { children: React.ReactNode }) {
  const { collapsed } = useSidebar()
  return (
    <main
      className={`transition-all duration-300 min-h-screen bg-slate-50 dark:bg-[#0B1120] ${
        collapsed ? 'md:pl-16' : 'md:pl-64'
      }`}
    >
      <div className="p-4 md:p-8 pt-16 md:pt-8 w-full">{children}</div>
    </main>
  )
}
