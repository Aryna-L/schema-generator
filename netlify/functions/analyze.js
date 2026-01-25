const axios = require('axios');
const cheerio = require('cheerio');

exports.handler = async (event) => {
  // CORS headers for Cloudflare Pages
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json'
  };

  // Handle OPTIONS preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  const { url } = event.queryStringParameters || {};
  
  if (!url) {
    return { 
      statusCode: 400, 
      headers,
      body: JSON.stringify({ error: "URL parameter is required" })
    };
  }

  // Validate URL format
  try {
    new URL(url);
  } catch(e) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: "Invalid URL format" })
    };
  }

  try {
    const { data } = await axios.get(url, { 
      headers: { 
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      timeout: 10000, // 10 second timeout
      maxRedirects: 5
    });
    
    const $ = cheerio.load(data);
    const text = $('body').text();
    const html = $('body').html();
    
    let recs = [];

    // 1. FAQ Logic: Looks for structured Q&A or many question marks
    const questionCount = (text.match(/\?/g) || []).length;
    const hasDL = html.includes('<dl>') && html.includes('<dt>');
    const hasFAQText = text.toLowerCase().includes('frequently asked') || 
                       text.toLowerCase().includes('faq');
    
    if (hasDL || questionCount > 5 || hasFAQText) {
      recs.push('FAQPage');
    }

    // 2. Article Logic: Looks for <article> tags or long-form text
    const hasArticleTag = $('article').length > 0;
    const hasLongContent = text.length > 2000;
    const hasBlogIndicators = text.toLowerCase().includes('posted on') || 
                               text.toLowerCase().includes('by author') ||
                               $('article header').length > 0;
    
    if (hasArticleTag || (hasLongContent && hasBlogIndicators)) {
      recs.push('Article');
    }

    // 3. Product Logic: Looks for price symbols or "cart/buy" buttons
    const hasPriceSymbols = text.includes('$') || text.includes('€') || 
                             text.includes('£') || text.includes('¥');
    const hasEcommerce = text.toLowerCase().includes('add to cart') || 
                          text.toLowerCase().includes('buy now') ||
                          text.toLowerCase().includes('price:') ||
                          $('.price, .product-price, [class*="price"]').length > 0;
    
    if (hasPriceSymbols && hasEcommerce) {
      recs.push('Product');
    }

    // 4. Local Business: Looks for phone number patterns or addresses
    const phoneRegex = /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/;
    const hasPhone = phoneRegex.test(text);
    const hasAddress = text.toLowerCase().includes('address:') || 
                        text.toLowerCase().includes('street') || 
                        text.toLowerCase().includes('zip code') ||
                        $('[itemtype*="PostalAddress"]').length > 0;
    const hasHours = text.toLowerCase().includes('hours:') || 
                      text.toLowerCase().includes('open');
    
    if ((hasPhone && hasAddress) || hasHours) {
      recs.push('LocalBusiness');
    }

    // 5. Video Logic: Looks for video embeds
    const hasYouTube = html.includes('youtube.com') || html.includes('youtu.be');
    const hasVimeo = html.includes('vimeo.com');
    const hasVideoTag = $('video').length > 0;
    const hasIframeVideo = $('iframe[src*="youtube"], iframe[src*="vimeo"]').length > 0;
    
    if (hasYouTube || hasVimeo || hasVideoTag || hasIframeVideo) {
      recs.push('VideoObject');
    }

    // 6. Organization Logic: Looks for "About" or company info
    const hasAbout = text.toLowerCase().includes('about us') || 
                      text.toLowerCase().includes('our company') ||
                      text.toLowerCase().includes('our team');
    const hasLogo = $('img[alt*="logo" i], .logo img, [class*="logo"]').length > 0;
    
    if (hasAbout && hasLogo) {
      recs.push('Organization');
    }

    // Remove duplicates and ensure at least WebPage is included
    recs = [...new Set(recs)];
    if (recs.length === 0 || !recs.includes('WebPage')) {
      recs.push('WebPage');
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        title: $('title').text().trim() || $('h1').first().text().trim() || "Untitled Page",
        description: $('meta[name="description"]').attr('content') || 
                     $('meta[property="og:description"]').attr('content') || 
                     text.substring(0, 160).trim(),
        url: url,
        recommendations: recs
      })
    };
    
  } catch (error) {
    console.error('Analysis error:', error.message);
    
    let errorMessage = "Analysis failed";
    if (error.code === 'ENOTFOUND') {
      errorMessage = "URL not found or DNS resolution failed";
    } else if (error.code === 'ETIMEDOUT') {
      errorMessage = "Request timed out - site took too long to respond";
    } else if (error.response?.status === 403) {
      errorMessage = "Access forbidden - site may be blocking scrapers";
    } else if (error.response?.status === 404) {
      errorMessage = "Page not found (404)";
    } else if (error.response?.status) {
      errorMessage = `Server returned error ${error.response.status}`;
    }
    
    return { 
      statusCode: 500, 
      headers,
      body: JSON.stringify({ 
        error: errorMessage,
        details: error.message
      })
    };
  }
};
