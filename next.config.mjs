/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'prisma', 'pdf-parse'],
  },
  // Desabilita cache do webpack em dev para evitar corrupção
  webpack: (config, { dev }) => {
    if (dev) {
      config.cache = false
    }
    return config
  },
  // Suprime logs de rotas não encontradas de ferramentas externas
  logging: {
    fetches: {
      fullUrl: false,
    },
  },
}

export default nextConfig
