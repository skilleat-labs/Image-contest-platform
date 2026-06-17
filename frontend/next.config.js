/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  async rewrites() {
    // Docker 내부: pocketbase 서비스명, 로컬 직접 실행 시: localhost:8090
    const pbUrl = process.env.PB_INTERNAL_URL || 'http://pocketbase:8090';
    return [
      {
        source: '/pb/:path*',
        destination: `${pbUrl}/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
