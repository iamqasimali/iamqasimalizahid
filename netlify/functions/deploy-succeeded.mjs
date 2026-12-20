// Netlify runs a function named "deploy-succeeded" after every successful deploy.
// On production deploys it sends every URL in the sitemap to IndexNow, so Bing
// (which ChatGPT search and Copilot use) and other IndexNow engines recrawl them
// within hours instead of waiting for their next visit.
// The key is public by design: IndexNow checks it at https://iamqasimali.dev/<key>.txt.
const SITE = "https://iamqasimali.dev";
const HOST = "iamqasimali.dev";
const KEY = "f80bb5aa4883306bb62a3891d554e3a7";

export const handler = async (event) => {
  let deploy = {};
  try {
    deploy = JSON.parse(event.body || "{}").payload || {};
  } catch {
    deploy = {};
  }

  if (deploy.context && deploy.context !== "production") {
    return { statusCode: 200, body: `IndexNow skipped for ${deploy.context} deploy` };
  }

  const sitemap = await fetch(`${SITE}/sitemap.xml`).then((res) => res.text());
  const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
  if (urlList.length === 0) {
    return { statusCode: 200, body: "IndexNow skipped: no URLs in sitemap" };
  }

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
  });

  console.log(`IndexNow: sent ${urlList.length} URLs, response ${res.status}`);
  return { statusCode: 200, body: `IndexNow ${res.status} for ${urlList.length} URLs` };
};
