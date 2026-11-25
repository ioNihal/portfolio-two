import { getSlugs } from "@/lib/blog";

export default function sitemap() {
  const baseUrl = "https://www.nihalu.com";
  const lastContentUpdate = new Date().toISOString();


  const blogPages = getSlugs().map((slug) => ({
    url: `${baseUrl}/blog/${slug}`,
    lastModified: lastContentUpdate,
    changeFrequency: "yearly",
    priority: 0.7,
  }));

  return [
    {
      url: baseUrl,
      lastModified: lastContentUpdate,
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: lastContentUpdate,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/games`,
      lastModified: lastContentUpdate,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...["2048", "snake", "tic-tac-toe", "flappy"].map((slug) => ({
      url: `${baseUrl}/games/${slug}`,
      lastModified: lastContentUpdate,
      changeFrequency: "monthly",
      priority: 0.6,
    })),
    ...blogPages,
  ];
}
