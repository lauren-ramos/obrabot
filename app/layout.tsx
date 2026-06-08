import type { Metadata } from 'next'
import './globals.css'
import Sidebar from '@/components/Sidebar'
import MainWrapper from '@/components/MainWrapper'
import { ThemeProvider } from '@/components/ThemeProvider'
import { SidebarProvider } from '@/context/SidebarContext'

export const metadata: Metadata = {
  title: 'PreviObra IA',
  description: 'Agente de IA para previsões de encerramento de obras',
  icons: { icon: '/image/icon.png' },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="min-h-screen">
        <ThemeProvider>
          <SidebarProvider>
            <Sidebar />
            <MainWrapper>{children}</MainWrapper>
          </SidebarProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
