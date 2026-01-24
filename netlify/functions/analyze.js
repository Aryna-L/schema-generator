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
    
    // Analyze content for schema recommendations
    const recommendations = [];
    const text = $('body').text().toLowerCase();
    const html = $('body').html().toLowerCase();

    if (html.includes('faq') || html.includes('question') || $('.faq-section').length > 0) recommendations.push('FAQPage');
    if ($('article').length > 0 || text.includes('published on')) recommendations.push('Article');
    if (text.includes('$') || text.includes('price') || text.includes('add to cart')) recommendations.push('Product');
    if (text.includes('step 1') || text.includes('how to')) recommendations.push('HowTo');
    if ($('video').length > 0 || html.includes('youtube.com/embed')) recommendations.push('VideoObject');
    
    // Always suggest WebPage as a baseline
    if (recommendations.length === 0) recommendations.push('WebPage');

    return {
      statusCode: 200,
      body: JSON.stringify({
        title: $('title').text(),
        description: $('meta[name="description"]').attr('content'),
        recommendations: [...new Set(recommendations)]
      }),
    };
  } catch (error) {
    return { statusCode: 500, body: JSON.stringify({ error: "Could not analyze URL" }) };
  }
};