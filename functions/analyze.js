export async function onRequest(context) {
  const { request } = context;
  const urlObj = new URL(request.url);
  const targetUrl = urlObj.searchParams.get("url");

  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Content-Type": "application/json"
  };

  if (request.method === "OPTIONS") {
    return new Response("", { status: 200, headers });
  }

  if (!targetUrl) {
    return new Response(
      JSON.stringify({ error: "URL parameter is required" }),
      { status: 400, headers }
    );
  }

  try {
    new URL(targetUrl);
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid URL format" }),
      { status: 400, headers }
    );
  }

  try {
    const res = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });

    const html = await res.text();

    const text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
                     .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
                     .replace(/<[^>]+>/g, " ");

    const recs = [];

    const questionCount = (text.match(/\?/g) || []).length;
    const hasFAQText = text.toLowerCase().includes("frequently asked") ||
                       text.toLowerCase().includes("faq");

    if (questionCount > 5 || hasFAQText) recs.push("FAQPage");

    const hasArticleTag = html.toLowerCase().includes("<article");
    const hasLongContent = text.length > 2000;
    const hasBlogIndicators = text.toLowerCase().includes("posted on") ||
                              text.toLowerCase().includes("by author");

    if (hasArticleTag || (hasLongContent && hasBlogIndicators)) {
      recs.push("Article");
    }

    const hasPriceSymbols =
      text.includes("$") || text.includes("€") ||
      text.includes("£") || text.includes("¥");

    const hasEcommerce =
      text.toLowerCase().includes("add to cart") ||
      text.toLowerCase().includes("buy now") ||
      text.toLowerCase().includes("price:");

    if (hasPriceSymbols && hasEcommerce) recs.push("Product");

    const phoneRegex =
      /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/;

    const hasPhone = phoneRegex.test(text);
    const hasAddress =
      text.toLowerCase().includes("address:") ||
      text.toLowerCase().includes("street") ||
      text.toLowerCase().includes("zip code");

    const hasHours =
      text.toLowerCase().includes("hours:") ||
      text.toLowerCase().includes("open");

    if ((hasPhone && hasAddress) || hasHours) {
      recs.push("LocalBusiness");
    }

    const hasYouTube =
      html.includes("youtube.com") || html.includes("youtu.be");

    const hasVimeo = html.includes("vimeo.com");

    if (hasYouTube || hasVimeo) recs.push("VideoObject");

    const hasAbout =
      text.toLowerCase().includes("about us") ||
      text.toLowerCase().includes("our company") ||
      text.toLowerCase().includes("our team");

    const hasLogo =
      html.toLowerCase().includes("logo");

    if (hasAbout && hasLogo) recs.push("Organization");

    if (recs.length === 0 || !recs.includes("WebPage")) {
      recs.push("WebPage");
    }

    let title = "Untitled Page";
    const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
    if (titleMatch) title = titleMatch[1].trim();

    return new Response(
      JSON.stringify({
        title,
        description: text.substring(0, 160).trim(),
        url: targetUrl,
        recommendations: [...new Set(recs)]
      }),
      { status: 200, headers }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: "Analysis failed",
        details: err.message
      }),
      { status: 500, headers }
    );
  }
}
