/** @type {import('next').NextConfig} */
const nextConfig = {
  output: process.env.BUILD_FOR_CAPACITOR === 'true' ? 'export' : undefined,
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
}

export default nextConfig
