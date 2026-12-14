/** Ekspor statis: hasil build di folder out/, cocok untuk Vercel tanpa server. */
const nextConfig = {
  output: "export",
  images: { unoptimized: true },
};
export default nextConfig;
