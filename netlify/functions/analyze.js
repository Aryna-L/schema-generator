const axios = require('axios');
const cheerio = require('cheerio');

exports.handler = async (event) => {
  const { url } = event.queryStringParameters;
  if (!url) return { statusCode: 400, body: "URL is required" };

  try {
    const { data } = await axios.get(url, { 
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } 
    });
    const $ = cheerio.load(data);
    const text = $('body').text();
    const html = $('body').html();
    
    let recs = [];

    // 1. FAQ Logic: Looks for structured Q&A or many question marks
    const questionCount = (text.match(/\?/g) || []).length;
    if (html.includes('<dt>') || questionCount > 3 || text.toLowerCase().includes('frequently asked')) {
      recs.push('FAQPage');
    }

    // 2. Article Logic: Looks for <article> tags or long-form text
    if ($('article').length > 0 || text.length > 2000) {
      recs.push('Article');
    }

    // 3. Product Logic: Looks for price symbols or "cart/buy" buttons
    if (text.includes('$') || text.includes('£') || text.toLowerCase().includes('add to cart') || text.toLowerCase().includes('price:')) {
      recs.push('Product');
    }

    // 4. Local Business: Looks for phone number patterns or addresses
    const phoneRegex = /(\+?\d{1,2}\s?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/;
    if (phoneRegex.test(text) || text.toLowerCase().includes('street') || text.toLowerCase().includes('zip code')) {
      recs.push('LocalBusiness');
    }

    // 5. Video Logic: Looks for video embeds
    if (html.includes('youtube.com') || html.includes('vimeo.com') || $('video').length > 0) {
      recs.push('VideoObject');
    }

    // 6. Professional/Person Logic: Looks for "About Me" or "Team"
    if (text.toLowerCase().includes('about us') || text.toLowerCase().includes('our team')) {
      recs.push('Organization');
    }

    // Always include WebPage as a wrapper
    recs.push('WebPage');

    return {
      statusCode: 200,
      body: JSON.stringify({
        title: $('title').text() || "Untitled Page",
        description: $('meta[name="description"]').attr('content') || "",
        recommendations: [...new Set(recs)] // Removes duplicates
      }),
    };
  } catch (error) {
    return { statusCode: 500, body: JSON.stringify({ error: "Analysis failed" }) };
  }
};
