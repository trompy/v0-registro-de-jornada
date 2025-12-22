/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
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
  trailingSlash: true,
  webpack: (config, { isServer }) => {
    // Excluir archivos de scripts que usan dependencias nativas no necesarias en producción
    config.externals = config.externals || []
    if (isServer) {
      config.externals.push('pg', 'pg-native')
    }
    
    return config
  },
}

export default nextConfig
