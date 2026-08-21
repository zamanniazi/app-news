import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Helper: Upgrade common thumbnail URLs to full high-definition URLs
function upgradeToHdImageUrl(url: string): string {
  let u = url.trim();
  // Remove small thumbnail dimension parameters (e.g. ?w=300, ?width=400, /thumb/)
  u = u.replace(/\/thumb\//g, '/');
  u = u.replace(/\/\d+px-[^\/]+$/, (match) => {
    // If it's a wikimedia thumb path like /thumb/a/b/file.jpg/800px-file.jpg -> strip thumb
    return '';
  });
  u = u.replace(/([?&])(w|width|h|height)=\d+/gi, '');
  return u;
}

// Helper: Extract images directly from article webpage HTML (og:image, twitter:image, article <img>)
async function extractArticleImagesAndText(url: string): Promise<{ text: string; articleImages: string[] }> {
  const articleImages: string[] = [];
  const seen = new Set<string>();

  const addImg = (rawSrc: string | null | undefined, isPrimary = false) => {
    if (!rawSrc) return;
    let clean = rawSrc.trim();
    if (!clean || clean.startsWith('data:') || clean.includes('.svg') || clean.includes('icon') || clean.includes('logo') || clean.includes('avatar') || clean.includes('banner-ad')) return;
    try {
      if (clean.startsWith('//')) clean = 'https:' + clean;
      else if (clean.startsWith('/')) {
        const u = new URL(url);
        clean = `${u.origin}${clean}`;
      }
      if (!seen.has(clean)) {
        seen.add(clean);
        if (isPrimary) {
          articleImages.unshift(clean);
        } else {
          articleImages.push(clean);
        }
      }
    } catch {
      // ignore invalid URLs
    }
  };

  let textContent = '';

  // 1. Fetch raw HTML directly to grab highest resolution og:image, twitter:image and lead pictures
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      },
    });
    clearTimeout(timeout);

    if (res.ok) {
      const html = await res.text();
      
      // Grab Open Graph HD image (Lead story photo)
      const ogMatch = html.match(/<meta[^>]+property=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i) ||
                      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
                      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      if (ogMatch) addImg(ogMatch[1], true);

      // Grab Twitter image
      const twMatch = html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i) ||
                      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i);
      if (twMatch) addImg(twMatch[1], true);

      // Grab <figure> or <article> <img> tags
      const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
      let imgMatch;
      while ((imgMatch = imgRegex.exec(html)) !== null) {
        addImg(imgMatch[1]);
        if (articleImages.length >= 10) break;
      }

      const stripped = html
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      textContent = stripped.slice(0, 7000);
    }
  } catch (err) {
    console.warn('Direct HTML scrape error:', err);
  }

  // 2. Try Jina Reader as backup text & markdown images
  try {
    const readerUrl = `https://r.jina.ai/${encodeURIComponent(url)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(readerUrl, {
      signal: controller.signal,
      headers: {
        'Accept': 'text/plain',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });
    clearTimeout(timeout);
    if (res.ok) {
      const jinaText = await res.text();
      if (!textContent || jinaText.length > textContent.length) {
        textContent = jinaText;
      }
      const mdImgRegex = /!\[.*?\]\((https?:\/\/[^\s\)]+)\)/g;
      let m;
      while ((m = mdImgRegex.exec(jinaText)) !== null) {
        addImg(m[1]);
      }
    }
  } catch (err) {
    console.warn('Jina fetch error:', err);
  }

  return {
    text: (textContent || '').slice(0, 8000),
    articleImages,
  };
}

// 1. Generate News + YouTube Shorts SEO + Deep Visual Search Keywords
app.post('/api/generate-news', async (req, res) => {
  try {
    const {
      url,
      text,
      imageBase64,
      imageMimeType,
      lengthMode = 'standard',
      targetScript = 'cyrillic',
    } = req.body;

    let contentText = (text || '').trim();
    let originalArticleImages: string[] = [];

    if (url && url.trim()) {
      try {
        const fetched = await extractArticleImagesAndText(url.trim());
        contentText = contentText ? `${contentText}\n\n${fetched.text}` : fetched.text;
        originalArticleImages = fetched.articleImages;
      } catch (e: any) {
        if (!contentText && !imageBase64) {
          return res.status(400).json({
            error: `Failed to fetch URL: ${e.message || 'Network error'}. Please paste article text manually.`,
          });
        }
      }
    }

    if (!contentText && !imageBase64) {
      return res.status(400).json({ error: 'Please provide a news link, text, or screenshot image.' });
    }

    const scriptInstruction = targetScript === 'latin'
      ? "O'zbek tilida (Lotin alifbosida / Uzbek Latin script)"
      : "Ўзбек тилида (Кирилл алифбосида / Uzbek Cyrillic script)";

    let lengthInstruction = "";
    if (lengthMode === 'snappy') {
      lengthInstruction = `- "heading": 4-6 words maximum, ultra punchy & captivating headline.
- "body": 1-2 sharp, highly energetic sentences explanation (~140 characters).`;
    } else if (lengthMode === 'detailed') {
      lengthInstruction = `- "heading": 7-12 words, comprehensive and impactful headline.
- "body": 3-5 well-structured, clear sentences explanation giving key context & quotes (~320-400 characters).`;
    } else {
      lengthInstruction = `- "heading": 6-9 words, captivating headline.
- "body": 2-3 engaging, informative sentences explanation (~220-280 characters).`;
    }

    const prompt = `You are an elite news editor and viral YouTube Shorts creator specializing in Uzbek & international breaking news.
Analyze the provided news information (text and/or image) and produce a high-impact 9:16 post graphic copy (Headline + Explanation summary), viral YouTube Shorts metadata (Title, Hashtags, Description), highly specific Google Lens-style visual search queries to find copyright-free matching Full HD press photos, and an AI Image generation prompt.

Language Requirement:
- The visual graphic text ("heading", "body") MUST be written strictly in ${scriptInstruction}.
- The "youtubeTitle" must be in ${scriptInstruction} or Uzbek conversational style with strong emotional hook, emoji, and under 80 characters.
- The "youtubeHashtags" must contain 10-15 high-ranking trending hashtags (mix of Uzbek and universal trending tags like #shorts, #uzbekistan, #yangiliklar, #tezkor, #toshkent, #xabarlar, #trend, etc.).
- "photoSearchKeywords" MUST be 4-6 highly specific English/Russian search queries identifying the exact personalities, places, buildings, sports teams, vehicles, or event concepts in this news item for precise press photo lookup.
- "visualEntities" list 3-5 main visual entities/subjects in the news (e.g. "Shavkat Mirziyoyev", "Tashkent City Hall", "Uzbekistan Football Team", "Tashkent Metro").
- "aiImagePrompt" must be a descriptive photorealistic prompt in English describing an editorial press photo for this news item (journalistic style, authentic lighting, no text, no watermarks, high resolution).

Format Rules:
${lengthInstruction}

Return ONLY valid JSON matching this schema:
{
  "heading": "string",
  "body": "string",
  "category": "ТЕЗКОР | ЖАҲОН | СПОРТ | СИЁСАТ | ЖАМИЯТ | ҲОДИСА | ИҚТИСОДИЁТ | ТЕХНОЛОГИЯ",
  "youtubeTitle": "string (viral, high CTR, max 80 chars with emoji)",
  "youtubeHashtags": ["#Shorts", "#Uzbekistan", "..."],
  "youtubeDescription": "string (multi-line engaging description for YouTube Shorts with call to action & hashtags)",
  "photoSearchKeywords": ["exact name/event 1", "exact name/event 2", "..."],
  "visualEntities": ["Entity 1", "Entity 2"],
  "aiImagePrompt": "string (in English, high-quality photorealistic editorial news photo description)"
}

News Information:
"""
${contentText || '[Image provided for multimodal analysis]'}
"""`;

    const parts: any[] = [{ text: prompt }];

    if (imageBase64) {
      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      parts.push({
        inlineData: {
          mimeType: imageMimeType || 'image/jpeg',
          data: cleanBase64,
        },
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.7-flash',
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
      },
    });

    const rawText = response.text || '{}';
    const cleanJson = rawText.replace(/```json|```/g, '').trim();
    const data = JSON.parse(cleanJson);

    return res.json({
      success: true,
      data: {
        ...data,
        originalArticleImages,
      },
    });
  } catch (err: any) {
    console.error('Error generating news:', err);
    return res.status(500).json({
      error: err.message || 'Failed to process news with AI.',
    });
  }
});

// 2. AI Image Generation Endpoint (Multi-provider fallback: Gemini Imagen 3 -> Full HD Pollinations Realism)
app.post('/api/generate-image', async (req, res) => {
  try {
    const { prompt, aspectRatio = '9:16' } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'Image prompt is required.' });
    }

    const cleanPrompt = prompt.replace(/[\n\r]+/g, ' ').trim();
    const enhancedPrompt = `Ultra HD 4k resolution, crisp clean focus, 1080x1920 high definition, authentic journalistic documentary photography, professional press news camera shot, realistic depth of field, natural editorial lighting, no blur, no noise, no artifacts, no text, no watermarks: ${cleanPrompt}`;

    // 1. Try Gemini Image Generation
    try {
      const geminiResponse = await ai.models.generateContent({
        model: 'gemini-3.1-flash-image',
        contents: {
          parts: [{ text: enhancedPrompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: aspectRatio === '9:16' ? '9:16' : '3:4',
            imageSize: '1K',
          },
        },
      });

      const parts = geminiResponse.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part.inlineData && part.inlineData.data) {
          const mime = part.inlineData.mimeType || 'image/png';
          return res.json({
            success: true,
            provider: 'gemini',
            imageUrl: `data:${mime};base64,${part.inlineData.data}`,
          });
        }
      }
    } catch (geminiErr: any) {
      console.warn('Gemini image model fallback:', geminiErr.message);
    }

    // 2. High-speed, Full HD 1080x1920 Photorealistic AI Generation Engine (Pollinations Flux Realism)
    try {
      const seed = Math.floor(Math.random() * 10000000);
      const encodedPrompt = encodeURIComponent(enhancedPrompt);
      // Native 1080x1920 Full HD 9:16 canvas resolution
      const pollUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1080&height=1920&seed=${seed}&model=flux-realism&nologo=true&enhance=true`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 22000);
      const pollRes = await fetch(pollUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (pollRes.ok) {
        const buffer = Buffer.from(await pollRes.arrayBuffer());
        const base64 = buffer.toString('base64');
        return res.json({
          success: true,
          provider: 'flux-realism-hd',
          imageUrl: `data:image/jpeg;base64,${base64}`,
        });
      }
    } catch (pollErr: any) {
      console.error('Pollinations generation error:', pollErr);
    }

    return res.status(500).json({
      error: 'Image generation service timed out. Please select from the HD Real Photos gallery or upload your own image.',
    });
  } catch (err: any) {
    console.error('Error in generate-image:', err);
    return res.status(500).json({ error: err.message || 'Image generation error' });
  }
});

// 3. Search Real Photos with Google Lens Style Visual Similarity and Crystal Clear Full HD Press Archives
app.post('/api/search-photos', async (req, res) => {
  try {
    const { queries, originalImages = [] } = req.body;
    const queryList: string[] = Array.isArray(queries) ? queries : [req.body.query].filter(Boolean);

    const photoResults: Array<{ url: string; thumb: string; title: string; source: string; isOriginal?: boolean }> = [];
    const seenUrls = new Set<string>();

    // 1. Add Original Source Article Images First (Full resolution)
    if (Array.isArray(originalImages)) {
      for (const origUrl of originalImages) {
        if (origUrl && !seenUrls.has(origUrl)) {
          seenUrls.add(origUrl);
          photoResults.push({
            url: origUrl,
            thumb: origUrl,
            title: 'Original News Article Image (HD)',
            source: 'Original Source',
            isOriginal: true,
          });
        }
      }
    }

    // 2. Search Wikimedia Commons with high-precision keywords for Full HD / 4K images
    for (const q of queryList.slice(0, 4)) {
      if (!q || !q.trim()) continue;
      const cleanQ = q.trim();

      try {
        // Query Wikimedia Commons with full image URL and high-res 2560px thumb
        const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ)}&gsrnamespace=6&gsrlimit=10&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=2048&format=json&origin=*`;
        const wikiRes = await fetch(wikiUrl);
        if (wikiRes.ok) {
          const data: any = await wikiRes.json();
          const pages = data.query?.pages ? Object.values(data.query.pages) : [];
          for (const page of pages as any[]) {
            const info = page.imageinfo?.[0];
            if (info && info.mime && info.mime.startsWith('image/') && !info.mime.includes('svg')) {
              // Master original uncompressed image URL
              const fullMasterUrl = info.url;
              const highResThumb = info.thumburl || info.url;
              if (fullMasterUrl && !seenUrls.has(fullMasterUrl)) {
                seenUrls.add(fullMasterUrl);
                photoResults.push({
                  url: fullMasterUrl, // Send original uncompressed HD/4K file for canvas
                  thumb: highResThumb,
                  title: page.title?.replace(/^File:/, '') || cleanQ,
                  source: 'Wikimedia Press (Full HD)',
                });
              }
            }
          }
        }
      } catch (err) {
        console.warn('Wiki search error:', err);
      }

      // 3. Search Unsplash Public High-Res Archive (Ultra HD 2400px quality)
      try {
        const unsplashUrl = `https://unsplash.com/napi/search/photos?query=${encodeURIComponent(cleanQ)}&per_page=6`;
        const unsplashRes = await fetch(unsplashUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        });
        if (unsplashRes.ok) {
          const uData: any = await unsplashRes.json();
          for (const photo of uData.results || []) {
            const fullHdUrl = photo.urls?.raw
              ? `${photo.urls.raw}&w=2400&q=95&auto=format&fit=crop`
              : photo.urls?.full || photo.urls?.regular;
            const thumbUrl = photo.urls?.regular || photo.urls?.small || fullHdUrl;
            if (fullHdUrl && !seenUrls.has(fullHdUrl)) {
              seenUrls.add(fullHdUrl);
              photoResults.push({
                url: fullHdUrl,
                thumb: thumbUrl,
                title: photo.alt_description || photo.description || cleanQ,
                source: 'Unsplash (Ultra HD)',
              });
            }
          }
        }
      } catch (err) {
        // ignore unsplash rate limits
      }

      // 4. Search Openverse Press & Public Archives
      try {
        const ovUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&page_size=8&license_type=commercial,modification`;
        const ovRes = await fetch(ovUrl);
        if (ovRes.ok) {
          const ovData: any = await ovRes.json();
          for (const item of ovData.results || []) {
            if (item.url && !seenUrls.has(item.url)) {
              seenUrls.add(item.url);
              photoResults.push({
                url: item.url,
                thumb: item.thumbnail || item.url,
                title: item.title || cleanQ,
                source: 'Openverse (HD Free)',
              });
            }
          }
        }
      } catch (err) {
        console.warn('Openverse search error:', err);
      }

      if (photoResults.length >= 20) break;
    }

    return res.json({
      success: true,
      results: photoResults,
    });
  } catch (err: any) {
    console.error('Error searching photos:', err);
    return res.status(500).json({ error: err.message || 'Failed to search photos.' });
  }
});

// 4. Image Proxy to bypass Canvas CORS issues & hotlinking protection while preserving full resolution
app.get('/api/proxy-image', async (req, res) => {
  try {
    const imageUrl = req.query.url as string;
    if (!imageUrl) {
      return res.status(400).send('Image URL is required');
    }

    const imageRes = await fetch(imageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'Referer': new URL(imageUrl).origin,
      },
    });

    if (!imageRes.ok) {
      return res.status(imageRes.status).send('Failed to fetch image');
    }

    const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const buffer = Buffer.from(await imageRes.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    console.error('Proxy image error:', err);
    return res.status(500).send('Proxy error: ' + err.message);
  }
});

// Vite & Static file handler
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Post Ustasi Server listening on port ${PORT}`);
  });
}

startServer();
