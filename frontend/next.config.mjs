const backend = process.env.NEXA_API_ORIGIN;

export default {
  async redirects() {
    return ["/login", "/sign-in"].map(source => ({
      source,
      destination: "/",
      permanent: false,
    }));
  },

  async rewrites() {
    if (!backend) return [];

    const origin = new URL(backend);
    if (!["http:", "https:"].includes(origin.protocol) || origin.href !== origin.origin + "/") {
      throw new Error("NEXA_API_ORIGIN must be the HTTP(S) origin of the FastAPI service.");
    }

    return [
      { source: "/api/:path*", destination: origin.origin + "/:path*" },
    ];
  },
};
