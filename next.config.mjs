/** @type {import('next').NextConfig} */
export default {
  // Serveur autonome (.next/standalone) embarqué dans l'app Mac
  output: "standalone",
  images: { unoptimized: true },
};
