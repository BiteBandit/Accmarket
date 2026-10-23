/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['10.103.84.15', 'localhost:3000'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ncbyndyvmojhnbwheifq.supabase.co',
        port: '',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
};

module.exports = nextConfig;
