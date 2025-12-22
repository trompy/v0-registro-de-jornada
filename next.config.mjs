/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: process.cwd(),
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  webpack: (config, { isServer }) => {
    config.resolve = config.resolve || {}
    config.resolve.alias = config.resolve.alias || {}
    
    // Ignorar módulos de Capacitor que solo funcionan en dispositivos nativos
    if (!process.env.CAPACITOR_BUILD) {
      config.resolve.alias['@capacitor-community/background-geolocation'] = false
    }
    
    // Excluir dependencias nativas del bundle del servidor
    config.externals = config.externals || []
    if (isServer) {
      config.externals.push('pg', 'pg-native', '@capacitor-community/background-geolocation')
    }
    
    return config
  },
}

export default nextConfig
