/** @type {import('next').NextConfig} */
const nextConfig = {
    images: {
        domains: ['res.cloudinary.com'],
    },
    // Cloudflare Pages valida y sirve el build estático desde la carpeta "out".
    // En modo export, `next build` genera automáticamente `out/` (incluyendo `public/`).
    output: 'export',
};

module.exports = nextConfig;
