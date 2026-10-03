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
  webpack: (config) => {
    // En Vercel (build web) sustituir el plugin nativo de la APK por un stub.
    // En local (APK) VERCEL no está definido → usa el módulo real.
    if (process.env.VERCEL) {
      config.resolve.alias["@capacitor-community/background-geolocation"] =
        process.cwd() + "/lib/stubs/background-geolocation-stub.ts"
    }
    return config
  },
}

export default nextConfig
