import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles,
  Search,
  Image as ImageIcon,
  Copy,
  Check,
  Download,
  Upload,
  RefreshCw,
  Sliders,
  Palette,
  Layers,
  Type,
  Youtube,
  Hash,
  Share2,
  Settings,
  Plus,
  Trash2,
  ExternalLink,
  ChevronRight,
  ZoomIn,
  Move,
  RotateCcw,
  Globe,
  Radio,
  FileText,
  AlertCircle,
  Crop,
  Camera,
  ShieldCheck,
  SearchCode,
  Minimize2,
  Maximize2,
  Smartphone
} from 'lucide-react';

import {
  Channel,
  LayoutTemplate,
  LengthMode,
  ScriptMode,
  PanelTheme,
  HeadingFont,
  PostContent,
  CanvasStyleConfig,
  PhotoResult
} from './types';
import { drawCanvasPost } from './canvasRenderer';
import { autoCropScreenshotBorders, loadImageSafely } from './utils';

const DEFAULT_CHANNELS: Channel[] = [
  {
    id: 'c1',
    name: 'Tezkor Xabarlar',
    handle: '@tezkor_uz',
    logo: null
  },
  {
    id: 'c2',
    name: 'Jahon Yangiliklari',
    handle: '@jahon_press',
    logo: null
  }
];

const TEMPLATES: Array<{ id: LayoutTemplate; name: string; desc: string; icon: string }> = [
  {
    id: 'classic-split',
    name: 'Classic Editorial',
    desc: '46% Photo + Lower card with vertical accent stripe',
    icon: '📰'
  },
  {
    id: 'cinematic-full',
    name: 'Cinematic Full',
    desc: 'Full-bleed photo with atmospheric gradient overlay',
    icon: '🎬'
  },
  {
    id: 'breaking-news',
    name: 'Breaking News',
    desc: 'Top emergency flash bar, sharp angles & high impact',
    icon: '⚡'
  },
  {
    id: 'modern-magazine',
    name: 'Modernist Card',
    desc: 'Framed editorial sheet with balanced typographic margins',
    icon: '🏛️'
  },
  {
    id: 'floating-glass',
    name: 'Floating Glass',
    desc: 'Ambient blurred background with floating frosted card',
    icon: '✨'
  },
  {
    id: 'split-dualtone',
    name: 'Dual-Tone Graphic',
    desc: '50/50 graphic split with bold contrast divider',
    icon: '📐'
  }
];

const ACCENT_COLORS = [
  { name: 'Crimson Red', hex: '#D6293D' },
  { name: 'Amber Gold', hex: '#EAB308' },
  { name: 'Electric Blue', hex: '#2563EB' },
  { name: 'Emerald Green', hex: '#10B981' },
  { name: 'Neon Purple', hex: '#8B5CF6' },
  { name: 'Hot Pink', hex: '#EC4899' },
];

const CATEGORIES = [
  'ТЕЗКОР',
  'ЖАҲОН',
  'СПОРТ',
  'СИЁСАТ',
  'ИҚТИСОДИЁТ',
  'ТЕХНОЛОГИЯ',
  'ЖАМИЯТ',
  'ҲОДИСА'
];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Channels state
  const [channels, setChannels] = useState<Channel[]>(() => {
    try {
      const saved = localStorage.getItem('pu_channels');
      return saved ? JSON.parse(saved) : DEFAULT_CHANNELS;
    } catch {
      return DEFAULT_CHANNELS;
    }
  });
  const [activeChannelId, setActiveChannelId] = useState<string>(() => {
    return localStorage.getItem('pu_active_channel') || DEFAULT_CHANNELS[0].id;
  });

  // Source input state
  const [inputTab, setInputTab] = useState<'url' | 'text' | 'image'>('url');
  const [newsUrl, setNewsUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [sourceImage, setSourceImage] = useState<{ base64: string; mimeType: string; preview: string } | null>(null);
  const [lengthMode, setLengthMode] = useState<LengthMode>('standard');
  const [scriptMode, setScriptMode] = useState<ScriptMode>('cyrillic');

  // Loading & Status
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'info' | 'success' | 'error' } | null>(null);

  // Content state
  const [content, setContent] = useState<PostContent>({
    heading: 'ЎЗБЕКИСТОНДА МУҲИМ ЯНГИЛИК ВА ТЕЗКОР ХАБАРЛАР',
    body: 'Бугунги куннинг энг асосий воқеалари ва расмий баёнотлари. Батафсил маълумотлар ва таҳлиллар каналда.',
    category: 'ТЕЗКОР',
    dateStr: new Date().toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' }),
    showCategory: true,
    showDate: true,
    youtubeTitle: '🔥 ТЕЗКОР ХАБАР: Ўзбекистонда кутилмаган янгилик! #shorts',
    youtubeHashtags: ['#Shorts', '#Uzbekistan', '#Yangiliklar', '#Tezkor', '#Toshkent', '#Xabarlar', '#Bugun', '#News'],
    youtubeDescription: '⚡ Бугунги энг муҳим янгилик тафсилотлари.\n\nКаналга обуна бўлинг ва сўнгги хабарлардан хабардор бўлинг!\n\n#Shorts #Uzbekistan #Yangiliklar #Tezkor #Toshkent',
    photoKeywords: ['Uzbekistan news', 'Tashkent', 'Press conference'],
    visualEntities: ['Tashkent', 'Uzbekistan Media'],
    aiImagePrompt: 'A photorealistic press news photo of an official press conference in Tashkent, modern high-tech broadcasting setting, authentic lighting'
  });

  // Canvas Config
  const [config, setConfig] = useState<CanvasStyleConfig>({
    template: 'classic-split',
    panelTheme: 'dark',
    accentColor: '#D6293D',
    bgColor: '#0B0D10',
    headingColor: '#F8FAFC',
    bodyColor: '#CBD5E1',
    headingFont: 'Oswald',
    headingFontSize: 66,
    bodyFontSize: 42,
    imgZoom: 1.0,
    imgPosX: 0,
    imgPosY: 0,
    imgHeightRatio: 0.38,
    autoCrop: true,
    autoColors: true,
    badgePosition: 'top-left',
    badgeStyle: 'glass-pill',
    overlayDarkness: 60
  });

  // Current working image element for canvas
  const [canvasImage, setCanvasImage] = useState<HTMLImageElement | null>(null);

  // Photo search gallery
  const [photoGallery, setPhotoGallery] = useState<PhotoResult[]>([]);
  const [customPhotoQuery, setCustomPhotoQuery] = useState('');
  const [isSearchingPhotos, setIsSearchingPhotos] = useState(false);
  const [isGeneratingAiImage, setIsGeneratingAiImage] = useState(false);
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'original' | 'copyright-free'>('all');

  // Copy feedback states
  const [copiedTitle, setCopiedTitle] = useState(false);
  const [copiedHashtags, setCopiedHashtags] = useState(false);
  const [copiedAllPack, setCopiedAllPack] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // Modals & UI
  const [showChannelModal, setShowChannelModal] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isStandaloneApp, setIsStandaloneApp] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelHandle, setNewChannelHandle] = useState('');
  const [newChannelLogo, setNewChannelLogo] = useState<string | null>(null);

  // Check standalone mode and listen for PWA install event
  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
                         (window.navigator as any).standalone === true;
    setIsStandaloneApp(isStandalone);

    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handlePrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (isStandaloneApp) {
      setCopyToast('Aap pehle se hi App mode ke andar hain! 🚀');
      setTimeout(() => setCopyToast(null), 3000);
      return;
    }

    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredInstallPrompt(null);
          setCopyToast('App install ho rahi hai! 🎉');
          setTimeout(() => setCopyToast(null), 3000);
          return;
        }
      } catch (err) {
        console.error('Install prompt error:', err);
      }
    }
    setShowInstallModal(true);
  };

  // Active channel helper
  const activeChannel = channels.find(c => c.id === activeChannelId) || channels[0] || null;

  // Save channels to localStorage
  useEffect(() => {
    localStorage.setItem('pu_channels', JSON.stringify(channels));
  }, [channels]);

  useEffect(() => {
    if (activeChannelId) {
      localStorage.setItem('pu_active_channel', activeChannelId);
    }
  }, [activeChannelId]);

  // Redraw canvas helper
  const renderCanvas = useCallback(() => {
    if (!canvasRef.current) return;
    drawCanvasPost(
      canvasRef.current,
      content,
      config,
      canvasImage,
      activeChannel,
      () => {
        if (canvasRef.current) {
          drawCanvasPost(canvasRef.current, content, config, canvasImage, activeChannel);
        }
      }
    );
  }, [content, config, canvasImage, activeChannel]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  useEffect(() => {
    document.fonts.ready.then(() => {
      renderCanvas();
    });
  }, [renderCanvas]);

  // Search photos helper
  const searchPhotosForNews = async (queries: string[], originalImages: string[] = []) => {
    setIsSearchingPhotos(true);
    try {
      const res = await fetch('/api/search-photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queries, originalImages }),
      });
      const data = await res.json();
      if (data.success && data.results && data.results.length > 0) {
        setPhotoGallery(data.results);
        // Automatically load first discovered photo if canvas is empty
        if (!canvasImage && data.results[0]?.url) {
          applyPhotoFromGallery(data.results[0].url);
        }
      }
    } catch (err) {
      console.warn('Search photos failed:', err);
    } finally {
      setIsSearchingPhotos(false);
    }
  };

  // Apply photo from gallery to canvas
  const applyPhotoFromGallery = async (photoUrl: string) => {
    try {
      setStatusMessage({ text: 'Loading image onto canvas...', type: 'info' });
      const img = await loadImageSafely(photoUrl);
      if (config.autoCrop) {
        const cropped = await autoCropScreenshotBorders(img);
        setCanvasImage(cropped);
      } else {
        setCanvasImage(img);
      }
      setConfig(prev => ({ ...prev, imgZoom: 1.0, imgPosX: 0, imgPosY: 0 }));
      setStatusMessage({ text: 'Image applied to 9:16 canvas!', type: 'success' });
    } catch (err: any) {
      setStatusMessage({ text: 'Failed to load selected image: ' + err.message, type: 'error' });
    }
  };

  // 1. GENERATE NEWS & YOUTUBE SHORTS SEO PACK + EXTRACT SOURCE PHOTOS
  const handleGenerate = async () => {
    if (inputTab === 'url' && !newsUrl.trim()) {
      setStatusMessage({ text: 'Please enter a valid news URL.', type: 'error' });
      return;
    }
    if (inputTab === 'text' && !rawText.trim()) {
      setStatusMessage({ text: 'Please paste news text.', type: 'error' });
      return;
    }
    if (inputTab === 'image' && !sourceImage) {
      setStatusMessage({ text: 'Please upload a news screenshot or photo.', type: 'error' });
      return;
    }

    setIsGenerating(true);
    setStatusMessage({ text: 'Extracting news, finding copyright-free visual matches & generating SEO pack...', type: 'info' });

    try {
      const res = await fetch('/api/generate-news', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: inputTab === 'url' ? newsUrl.trim() : undefined,
          text: inputTab === 'text' ? rawText.trim() : undefined,
          imageBase64: inputTab === 'image' ? sourceImage?.base64 : undefined,
          imageMimeType: inputTab === 'image' ? sourceImage?.mimeType : undefined,
          lengthMode,
          targetScript: scriptMode,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to generate content');
      }

      const generated = json.data;
      setContent(prev => ({
        ...prev,
        heading: generated.heading || prev.heading,
        body: generated.body || prev.body,
        category: generated.category || prev.category,
        youtubeTitle: generated.youtubeTitle || prev.youtubeTitle,
        youtubeHashtags: generated.youtubeHashtags || prev.youtubeHashtags,
        youtubeDescription: generated.youtubeDescription || prev.youtubeDescription,
        photoKeywords: generated.photoSearchKeywords || prev.photoKeywords,
        visualEntities: generated.visualEntities || prev.visualEntities,
        aiImagePrompt: generated.aiImagePrompt || prev.aiImagePrompt,
      }));

      // Automatically search for related copyright-free photos + link original scraped article photos
      const queriesToSearch = generated.photoSearchKeywords || [];
      const origImgs = generated.originalArticleImages || [];
      searchPhotosForNews(queriesToSearch, origImgs);

      // If source was an uploaded image, set it as canvas image
      if (inputTab === 'image' && sourceImage) {
        const img = new Image();
        img.onload = async () => {
          if (config.autoCrop) {
            const cropped = await autoCropScreenshotBorders(img);
            setCanvasImage(cropped);
          } else {
            setCanvasImage(img);
          }
        };
        img.src = sourceImage.preview;
      }

      setStatusMessage({
        text: 'Generated! Post copy, YouTube SEO and copyright-free matching photos are ready.',
        type: 'success',
      });
    } catch (err: any) {
      setStatusMessage({ text: 'Generation error: ' + (err.message || 'Server error'), type: 'error' });
    } finally {
      setIsGenerating(false);
    }
  };

  // 2. GENERATE AI PHOTOREALISTIC EDITORIAL IMAGE
  const handleGenerateAiImage = async () => {
    const promptToUse = content.aiImagePrompt || content.heading || 'Breaking news Uzbekistan';
    setIsGeneratingAiImage(true);
    setStatusMessage({ text: 'Generating AI photorealistic editorial news image...', type: 'info' });

    try {
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptToUse,
          aspectRatio: '9:16',
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'AI image generation error');
      }

      const img = await loadImageSafely(data.imageUrl);
      setCanvasImage(img);
      setConfig(prev => ({ ...prev, imgZoom: 1.0, imgPosX: 0, imgPosY: 0 }));
      setStatusMessage({ text: 'AI editorial image created and applied to 9:16 canvas!', type: 'success' });
    } catch (err: any) {
      setStatusMessage({
        text: 'AI image: ' + err.message + '. You can choose from the copyright-free gallery below or upload.',
        type: 'error',
      });
    } finally {
      setIsGeneratingAiImage(false);
    }
  };

  // Handle local image file upload for Canvas
  const handleLocalImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const img = new Image();
      img.onload = async () => {
        if (config.autoCrop) {
          const cropped = await autoCropScreenshotBorders(img);
          setCanvasImage(cropped);
        } else {
          setCanvasImage(img);
        }
        setConfig(prev => ({ ...prev, imgZoom: 1.0, imgPosX: 0, imgPosY: 0 }));
        setStatusMessage({ text: 'Local image uploaded & framed.', type: 'success' });
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  // Handle source image file for AI multimodal prompt
  const handleSourceImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const m = /^data:(.+?);base64,(.*)$/.exec(dataUrl);
      if (m) {
        setSourceImage({
          mimeType: m[1],
          base64: m[2],
          preview: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  // COPY TEXT HELPER
  const copyToClipboard = async (text: string, type: 'title' | 'hashtags' | 'all') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'title') {
        setCopiedTitle(true);
        setTimeout(() => setCopiedTitle(false), 2000);
      } else if (type === 'hashtags') {
        setCopiedHashtags(true);
        setTimeout(() => setCopiedHashtags(false), 2000);
      } else {
        setCopiedAllPack(true);
        setTimeout(() => setCopiedAllPack(false), 2000);
      }
    } catch {
      setStatusMessage({ text: 'Failed to copy to clipboard.', type: 'error' });
    }
  };

  // EXPORT 1080x1920 PNG
  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    try {
      const link = document.createElement('a');
      link.download = `post-ustasi-${Date.now()}.png`;
      link.href = canvasRef.current.toDataURL('image/png', 1.0);
      link.click();
      setStatusMessage({ text: 'High-res 1080×1920 PNG downloaded!', type: 'success' });
    } catch (err: any) {
      setStatusMessage({
        text: 'Download error: ' + err.message + '. Please ensure image CORS is clear.',
        type: 'error',
      });
    }
  };

  // COPY CANVAS IMAGE DIRECTLY TO CLIPBOARD
  const handleCopyImageToClipboard = async () => {
    if (!canvasRef.current) return;
    try {
      canvasRef.current.toBlob(async blob => {
        if (!blob) return;
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopiedImage(true);
        setTimeout(() => setCopiedImage(false), 2000);
        setStatusMessage({ text: 'Image copied to clipboard! Ready to paste.', type: 'success' });
      }, 'image/png');
    } catch (err: any) {
      setStatusMessage({ text: 'Direct image copy not supported in this browser. Please use Download PNG.', type: 'info' });
    }
  };

  // MASTER ACTION: Download PNG & Copy YouTube SEO Pack
  const handleDownloadAndCopySeo = async () => {
    handleDownloadPng();
    const fullSeoPack = `${content.youtubeTitle}\n\n${content.youtubeDescription}\n\n${content.youtubeHashtags.join(' ')}`;
    await copyToClipboard(fullSeoPack, 'all');
  };

  // CHANNEL MANAGEMENT
  const handleCreateChannel = () => {
    if (!newChannelName.trim()) return;
    const newChan: Channel = {
      id: `c_${Date.now()}`,
      name: newChannelName.trim(),
      handle: newChannelHandle.trim() || undefined,
      logo: newChannelLogo,
    };
    setChannels(prev => [...prev, newChan]);
    setActiveChannelId(newChan.id);
    setNewChannelName('');
    setNewChannelHandle('');
    setNewChannelLogo(null);
    setShowChannelModal(false);
    setStatusMessage({ text: `Channel "${newChan.name}" created!`, type: 'success' });
  };

  const handleDeleteChannel = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (channels.length <= 1) {
      setStatusMessage({ text: 'You must have at least one channel.', type: 'error' });
      return;
    }
    const updated = channels.filter(c => c.id !== id);
    setChannels(updated);
    if (activeChannelId === id) {
      setActiveChannelId(updated[0].id);
    }
  };

  // Filtered photo gallery list
  const filteredGallery = photoGallery.filter(item => {
    if (galleryFilter === 'original') return !!item.isOriginal;
    if (galleryFilter === 'copyright-free') return !item.isOriginal;
    return true;
  });

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F1F5F9] font-sans antialiased pb-20">
      {/* 1. TOP BAR (3-Zone Strict Single Row) */}
      <header className="sticky top-0 z-40 bg-[#101318]/90 backdrop-blur-md border-b border-[#21262D] px-4 lg:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Brand Zone: Exactly single text line with live dot */}
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-4 ring-rose-500/20 animate-pulse shrink-0" />
            <h1 className="font-bold text-lg tracking-wide uppercase text-white font-['Oswald']">
              Post Ustasi <span className="text-xs normal-case font-normal text-slate-400">· 9:16 Shorts Studio</span>
            </h1>
          </div>

          {/* Center Zone: Active Channel & Quick Selector */}
          <div className="hidden md:flex items-center gap-2 bg-[#171B22] border border-[#2A313C] rounded-lg px-3 py-1.5">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">Channel:</span>
            <select
              value={activeChannelId}
              onChange={e => setActiveChannelId(e.target.value)}
              className="bg-transparent text-sm font-semibold text-white focus:outline-none cursor-pointer"
            >
              {channels.map(c => (
                <option key={c.id} value={c.id} className="bg-[#171B22] text-white">
                  {c.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => setShowChannelModal(true)}
              className="ml-2 text-xs font-semibold text-rose-400 hover:text-rose-300 transition-colors"
            >
              + Manage
            </button>
          </div>

          {/* Action Zone: Master One-Click Export, Install Mobile App & Settings */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleInstallClick}
              className="flex items-center gap-1.5 bg-[#1C222C] hover:bg-[#252C38] border border-[#303846] text-slate-200 font-semibold text-xs px-3 py-2 rounded-lg transition-all active:scale-95 whitespace-nowrap cursor-pointer"
              title="Install on Mobile / PC"
            >
              <Smartphone className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">Install App</span>
              <span className="sm:hidden">Install</span>
            </button>
            <button
              onClick={handleDownloadAndCopySeo}
              className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs px-3.5 py-2 rounded-lg shadow-sm transition-all active:scale-95 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Post & SEO</span>
            </button>
            <button
              onClick={() => setShowChannelModal(true)}
              className="p-2 rounded-lg bg-[#1B2028] hover:bg-[#242A35] border border-[#2E3542] text-slate-300 transition-colors"
              title="Channels & Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Global Status Banner */}
      {statusMessage && (
        <div className="max-w-7xl mx-auto px-4 mt-3">
          <div
            className={`flex items-center justify-between text-xs px-4 py-2.5 rounded-lg border ${
              statusMessage.type === 'error'
                ? 'bg-rose-950/60 border-rose-800 text-rose-200'
                : statusMessage.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-800 text-emerald-200'
                : 'bg-blue-950/60 border-blue-800 text-blue-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{statusMessage.text}</span>
            </div>
            <button
              onClick={() => setStatusMessage(null)}
              className="text-xs opacity-70 hover:opacity-100 font-bold ml-4"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* MAIN STUDIO GRID */}
      <main className="max-w-7xl mx-auto px-4 lg:px-8 mt-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT CONTROLS COLUMN (7 COLS) */}
          <div className="lg:col-span-7 space-y-6">

            {/* STEP 1: INGEST NEWS & SELECT LENGTH */}
            <div className="bg-[#12151B] border border-[#232832] rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-rose-600/20 text-rose-500 font-bold text-xs flex items-center justify-center border border-rose-500/30">
                    1
                  </span>
                  <h2 className="font-semibold text-sm tracking-wide text-white uppercase font-['Oswald']">
                    Ingest News Story
                  </h2>
                </div>

                {/* Script Mode Toggle */}
                <div className="flex bg-[#0B0D10] border border-[#2A313C] rounded-lg p-0.5 text-xs">
                  <button
                    onClick={() => setScriptMode('cyrillic')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      scriptMode === 'cyrillic' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Кирилл
                  </button>
                  <button
                    onClick={() => setScriptMode('latin')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      scriptMode === 'latin' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Lotin
                  </button>
                </div>
              </div>

              {/* Ingestion Tabs */}
              <div className="flex border-b border-[#232832] gap-4 text-xs font-semibold">
                <button
                  onClick={() => setInputTab('url')}
                  className={`pb-2.5 flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                    inputTab === 'url' ? 'border-rose-500 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" /> News Link (URL)
                </button>
                <button
                  onClick={() => setInputTab('text')}
                  className={`pb-2.5 flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                    inputTab === 'text' ? 'border-rose-500 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" /> Raw Text
                </button>
                <button
                  onClick={() => setInputTab('image')}
                  className={`pb-2.5 flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                    inputTab === 'image' ? 'border-rose-500 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Screenshot / Photo
                </button>
              </div>

              {/* Tab Inputs */}
              {inputTab === 'url' && (
                <div>
                  <input
                    type="url"
                    placeholder="https://kun.uz/news/... or daryo.uz / bbc.com / gazeta.uz"
                    value={newsUrl}
                    onChange={e => setNewsUrl(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-[#2A313C] rounded-lg px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 font-mono"
                  />
                  <p className="text-[11px] text-slate-400 mt-1.5 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    AI extracts the story, finds the original article photos, and discovers matching copyright-free press photos.
                  </p>
                </div>
              )}

              {inputTab === 'text' && (
                <div>
                  <textarea
                    rows={4}
                    placeholder="Paste article text, Telegram channel post, or draft notes..."
                    value={rawText}
                    onChange={e => setRawText(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-[#2A313C] rounded-lg p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                  />
                </div>
              )}

              {inputTab === 'image' && (
                <div>
                  <label className="block border-2 border-dashed border-[#2E3644] hover:border-rose-500/60 rounded-lg p-4 text-center cursor-pointer transition-colors bg-[#0B0D10]">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={e => e.target.files?.[0] && handleSourceImageUpload(e.target.files[0])}
                    />
                    {sourceImage ? (
                      <div className="flex items-center justify-center gap-3">
                        <img src={sourceImage.preview} alt="Source" className="w-12 h-12 object-cover rounded-md" />
                        <div className="text-left">
                          <p className="text-xs font-semibold text-white">Screenshot Loaded</p>
                          <p className="text-[11px] text-emerald-400">Ready for multimodal analysis</p>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                        <p className="text-xs text-slate-300 font-medium">Upload Telegram / News screenshot</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">AI will extract headline, body, and subjects</p>
                      </div>
                    )}
                  </label>
                </div>
              )}

              {/* Length Mode Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Headline & Summary Length
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setLengthMode('snappy')}
                    className={`py-2 px-3 rounded-lg border text-left transition-all ${
                      lengthMode === 'snappy'
                        ? 'bg-rose-950/40 border-rose-500 text-white'
                        : 'bg-[#0B0D10] border-[#29303D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold">⚡ Snappy</p>
                    <p className="text-[10px] text-slate-500">4-6 words headline</p>
                  </button>
                  <button
                    onClick={() => setLengthMode('standard')}
                    className={`py-2 px-3 rounded-lg border text-left transition-all ${
                      lengthMode === 'standard'
                        ? 'bg-rose-950/40 border-rose-500 text-white'
                        : 'bg-[#0B0D10] border-[#29303D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold">⚖️ Standard</p>
                    <p className="text-[10px] text-slate-500">6-9 words headline</p>
                  </button>
                  <button
                    onClick={() => setLengthMode('detailed')}
                    className={`py-2 px-3 rounded-lg border text-left transition-all ${
                      lengthMode === 'detailed'
                        ? 'bg-rose-950/40 border-rose-500 text-white'
                        : 'bg-[#0B0D10] border-[#29303D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold">📜 Detailed</p>
                    <p className="text-[10px] text-slate-500">8-12 words + full context</p>
                  </button>
                </div>
              </div>

              {/* Master Generate Button */}
              <button
                onClick={handleGenerate}
                disabled={isGenerating}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold text-xs py-3 px-4 rounded-lg shadow-md transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Processing News & Visual Search...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate 9:16 Post + YouTube Shorts SEO Pack</span>
                  </>
                )}
              </button>
            </div>

            {/* STEP 2: YOUTUBE SHORTS SEO PACK */}
            <div className="bg-[#12151B] border border-[#232832] rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-[#232832] pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-red-600/20 text-red-500 border border-red-500/30">
                    <Youtube className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-sm text-white font-['Oswald'] uppercase tracking-wide">
                      YouTube Shorts SEO Pack
                    </h2>
                    <p className="text-[11px] text-slate-400">High CTR title, algorithmic tags & description</p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    const pack = `${content.youtubeTitle}\n\n${content.youtubeDescription}\n\n${content.youtubeHashtags.join(' ')}`;
                    copyToClipboard(pack, 'all');
                  }}
                  className="flex items-center gap-1.5 bg-[#1C222D] hover:bg-[#252D3C] text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#2E3747] text-slate-200 transition-colors"
                >
                  {copiedAllPack ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedAllPack ? 'Copied Full SEO' : 'Copy All SEO'}</span>
                </button>
              </div>

              <div className="space-y-3">
                {/* 1. Viral Title */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label className="text-slate-300 font-medium">Viral YouTube Title</label>
                    <button
                      onClick={() => copyToClipboard(content.youtubeTitle, 'title')}
                      className="text-slate-400 hover:text-white flex items-center gap-1 text-[11px] font-medium"
                    >
                      {copiedTitle ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedTitle ? 'Copied' : 'Copy Title'}</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={content.youtubeTitle}
                      onChange={e => setContent(prev => ({ ...prev, youtubeTitle: e.target.value }))}
                      className="w-full bg-[#0B0D10] border border-[#2E3644] rounded-lg px-3.5 py-2 text-sm text-white font-medium focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                {/* 2. Trending Hashtags */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label className="text-slate-300 font-medium flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5 text-amber-400" /> Algorithm-Ranking Trending Hashtags
                    </label>
                    <button
                      onClick={() => copyToClipboard(content.youtubeHashtags.join(' '), 'hashtags')}
                      className="text-slate-400 hover:text-white flex items-center gap-1 text-[11px] font-medium"
                    >
                      {copiedHashtags ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedHashtags ? 'Copied Hashtags' : 'Copy Tags'}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 p-2.5 bg-[#0B0D10] border border-[#2E3644] rounded-lg max-h-24 overflow-y-auto">
                    {content.youtubeHashtags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="text-xs bg-[#181D24] text-rose-300 border border-rose-900/40 px-2 py-0.5 rounded-md font-medium"
                      >
                        {tag.startsWith('#') ? tag : `#${tag}`}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 3. Shorts Description */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Ready-to-Upload Shorts Description
                  </label>
                  <textarea
                    rows={3}
                    value={content.youtubeDescription}
                    onChange={e => setContent(prev => ({ ...prev, youtubeDescription: e.target.value }))}
                    className="w-full bg-[#0B0D10] border border-[#2E3644] rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-red-500 font-mono"
                  />
                </div>
              </div>
            </div>

            {/* STEP 3: HEADLINE & EXPLANATION EDITOR */}
            <div className="bg-[#12151B] border border-[#232832] rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-rose-600/20 text-rose-500 font-bold text-xs flex items-center justify-center border border-rose-500/30">
                    2
                  </span>
                  <div>
                    <h2 className="font-semibold text-sm tracking-wide text-white uppercase font-['Oswald']">
                      Headline & Explanation
                    </h2>
                    <p className="text-[11px] text-slate-400">Clear, high-impact headline and story summary</p>
                  </div>
                </div>
              </div>

              {/* Headline */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="text-slate-300 font-medium">Headline</label>
                  <span className="text-slate-500 text-[11px]">{content.heading.length} chars</span>
                </div>
                <textarea
                  rows={2}
                  value={content.heading}
                  onChange={e => setContent(prev => ({ ...prev, heading: e.target.value }))}
                  placeholder="Enter headline..."
                  className="w-full bg-[#0B0D10] border border-[#2A313C] rounded-lg p-3 text-sm font-bold text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Explanation (Body) */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label className="text-slate-300 font-medium">Explanation / Story Summary</label>
                  <span className="text-slate-500 text-[11px]">{content.body.length} chars</span>
                </div>
                <textarea
                  rows={3}
                  value={content.body}
                  onChange={e => setContent(prev => ({ ...prev, body: e.target.value }))}
                  placeholder="Enter explanation text..."
                  className="w-full bg-[#0B0D10] border border-[#2A313C] rounded-lg p-3 text-sm text-slate-200 focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Typography & Sizing */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#232832]">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">Headline Font</label>
                  <select
                    value={config.headingFont}
                    onChange={e => setConfig(prev => ({ ...prev, headingFont: e.target.value as HeadingFont }))}
                    className="w-full bg-[#0B0D10] border border-[#2A313C] text-xs text-white rounded-lg p-2 focus:outline-none cursor-pointer"
                  >
                    <option value="Oswald">Oswald (Bold Impact)</option>
                    <option value="Bebas Neue">Bebas Neue (Condensed)</option>
                    <option value="Montserrat">Montserrat (Modern)</option>
                    <option value="Plus Jakarta Sans">Jakarta Sans (Clean)</option>
                    <option value="Roboto Serif">Roboto Serif (Editorial)</option>
                  </select>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Head Size</span>
                    <span>{config.headingFontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={44}
                    max={92}
                    value={config.headingFontSize}
                    onChange={e => setConfig(prev => ({ ...prev, headingFontSize: Number(e.target.value) }))}
                    className="w-full accent-rose-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Body Size</span>
                    <span>{config.bodyFontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={26}
                    max={58}
                    value={config.bodyFontSize}
                    onChange={e => setConfig(prev => ({ ...prev, bodyFontSize: Number(e.target.value) }))}
                    className="w-full accent-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* STEP 4: SMART IMAGE STUDIO & VISUAL SEARCH CAROUSEL */}
            <div className="bg-[#12151B] border border-[#232832] rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-rose-600/20 text-rose-500 font-bold text-xs flex items-center justify-center border border-rose-500/30">
                    3
                  </span>
                  <div>
                    <h2 className="font-semibold text-sm tracking-wide text-white uppercase font-['Oswald']">
                      Visual Lens & Matching Photos
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Find copyright-free matching editorial press photos or generate with AI
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleGenerateAiImage}
                    disabled={isGeneratingAiImage}
                    className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isGeneratingAiImage ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>AI Generate Image (No Key Needed)</span>
                  </button>
                </div>
              </div>

              {/* Quick Visual Entity Keywords */}
              {content.photoKeywords && content.photoKeywords.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <SearchCode className="w-3.5 h-3.5 text-rose-400" /> Visual Match Topics:
                  </span>
                  {content.photoKeywords.map((kw, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setCustomPhotoQuery(kw);
                        searchPhotosForNews([kw]);
                      }}
                      className="text-[11px] bg-[#171C24] hover:bg-[#202733] border border-[#2B3342] text-slate-200 px-2 py-0.5 rounded cursor-pointer transition-colors"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              )}

              {/* Photo Search Carousel / Gallery */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-300">
                      Discovered Photos ({filteredGallery.length})
                    </span>
                    {/* Gallery Filters */}
                    <div className="flex bg-[#0B0D10] border border-[#2A313C] rounded p-0.5 text-[10px]">
                      <button
                        onClick={() => setGalleryFilter('all')}
                        className={`px-2 py-0.5 rounded font-medium ${galleryFilter === 'all' ? 'bg-[#1E2530] text-white' : 'text-slate-400'}`}
                      >
                        All
                      </button>
                      <button
                        onClick={() => setGalleryFilter('original')}
                        className={`px-2 py-0.5 rounded font-medium ${galleryFilter === 'original' ? 'bg-[#1E2530] text-white' : 'text-slate-400'}`}
                      >
                        Original Scraped
                      </button>
                      <button
                        onClick={() => setGalleryFilter('copyright-free')}
                        className={`px-2 py-0.5 rounded font-medium ${galleryFilter === 'copyright-free' ? 'bg-[#1E2530] text-white' : 'text-slate-400'}`}
                      >
                        Copyright-Free Press
                      </button>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500">1-click to frame on 9:16 canvas</span>
                </div>

                {filteredGallery.length > 0 ? (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 p-2 bg-[#0B0D10] border border-[#2A313C] rounded-lg max-h-48 overflow-y-auto">
                    {filteredGallery.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => applyPhotoFromGallery(item.url)}
                        className="group relative aspect-square rounded-md overflow-hidden border border-[#2E3644] hover:border-rose-500 focus:outline-none transition-all cursor-pointer"
                        title={`${item.title} (${item.source})`}
                      >
                        <img
                          src={item.thumb}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                        {/* Source & Badge */}
                        <div className="absolute top-1 left-1">
                          {item.isOriginal ? (
                            <span className="text-[9px] bg-rose-600/90 text-white font-bold px-1 rounded shadow">
                              Source
                            </span>
                          ) : (
                            <span className="text-[9px] bg-black/70 text-slate-200 px-1 rounded">
                              Free
                            </span>
                          )}
                        </div>
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Check className="w-5 h-5 text-white drop-shadow" />
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-center p-4 bg-[#0B0D10] border border-[#2A313C] rounded-lg space-y-1">
                    <p className="text-xs text-slate-300 font-medium">
                      No photos in gallery for this filter.
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Search any subject below, click "AI Generate Image", or paste a news link to discover images.
                    </p>
                  </div>
                )}
              </div>

              {/* Custom Search Photos & Upload Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={customPhotoQuery}
                    onChange={e => setCustomPhotoQuery(e.target.value)}
                    placeholder="Search photo (e.g. Tashkent, President, Football)"
                    className="flex-1 bg-[#0B0D10] border border-[#2A313C] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                    onKeyDown={e => e.key === 'Enter' && customPhotoQuery.trim() && searchPhotosForNews([customPhotoQuery.trim()])}
                  />
                  <button
                    onClick={() => customPhotoQuery.trim() && searchPhotosForNews([customPhotoQuery.trim()])}
                    disabled={isSearchingPhotos}
                    className="px-3.5 py-2 bg-[#1E2530] hover:bg-[#283242] text-xs font-semibold text-white rounded-lg border border-[#2F394A] transition-colors cursor-pointer"
                  >
                    {isSearchingPhotos ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <label className="flex items-center justify-center gap-2 bg-[#1E2530] hover:bg-[#283242] text-slate-200 text-xs font-semibold py-2 px-3 rounded-lg border border-[#2F394A] cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5 text-slate-400" />
                  <span>Upload from Device</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => e.target.files?.[0] && handleLocalImageUpload(e.target.files[0])}
                  />
                </label>
              </div>

              {/* Framing, Photo Size, Zoom & Position Adjusters */}
              <div className="pt-3 border-t border-[#232832] space-y-3.5">
                {/* Photo Canvas Size (Small / Large option requested by user) */}
                <div className="bg-[#0B0D10] border border-[#262E3B] rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-rose-400" />
                      <label className="text-xs font-semibold text-slate-200">
                        Photo Canvas Size / Height
                      </label>
                    </div>
                    <span className="text-xs font-bold text-rose-400">
                      {Math.round((config.imgHeightRatio ?? 0.38) * 100)}% of Canvas
                    </span>
                  </div>

                  {/* Size Preset Buttons */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: 'Small (28%)', val: 0.28, tip: 'More text room' },
                      { label: 'Medium (38%)', val: 0.38, tip: 'Balanced default' },
                      { label: 'Large (48%)', val: 0.48, tip: 'Bigger photo' },
                      { label: 'Hero (58%)', val: 0.58, tip: 'Max photo height' },
                    ].map(preset => {
                      const isSelected = Math.abs((config.imgHeightRatio ?? 0.38) - preset.val) < 0.03;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setConfig(prev => ({ ...prev, imgHeightRatio: preset.val }))}
                          className={`py-1.5 px-2 rounded text-xs font-semibold transition-all cursor-pointer text-center ${
                            isSelected
                              ? 'bg-rose-600 text-white shadow-sm ring-1 ring-rose-400'
                              : 'bg-[#161B22] text-slate-300 hover:bg-[#1E2530] hover:text-white border border-[#2B3342]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Continuous Photo Height Slider */}
                  <div className="flex items-center gap-3 pt-1">
                    <Minimize2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <input
                      type="range"
                      min={20}
                      max={65}
                      value={Math.round((config.imgHeightRatio ?? 0.38) * 100)}
                      onChange={e => setConfig(prev => ({ ...prev, imgHeightRatio: Number(e.target.value) / 100 }))}
                      className="w-full accent-rose-500 cursor-pointer"
                    />
                    <Maximize2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.autoCrop}
                      onChange={e => setConfig(prev => ({ ...prev, autoCrop: e.target.checked }))}
                      className="accent-rose-500 rounded"
                    />
                    <span>Auto-Crop mobile status bars & navigation padding</span>
                  </label>
                  <button
                    onClick={() => setConfig(prev => ({ ...prev, imgHeightRatio: 0.38, imgZoom: 1.0, imgPosX: 0, imgPosY: 0 }))}
                    className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset All Image Settings
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Zoom / Scale</span>
                      <span>{config.imgZoom.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={250}
                      value={Math.round(config.imgZoom * 100)}
                      onChange={e => setConfig(prev => ({ ...prev, imgZoom: Number(e.target.value) / 100 }))}
                      className="w-full accent-rose-500 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Pan Horizontal</span>
                      <span>{config.imgPosX}%</span>
                    </div>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={config.imgPosX}
                      onChange={e => setConfig(prev => ({ ...prev, imgPosX: Number(e.target.value) }))}
                      className="w-full accent-rose-500 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Pan Vertical</span>
                      <span>{config.imgPosY}%</span>
                    </div>
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={config.imgPosY}
                      onChange={e => setConfig(prev => ({ ...prev, imgPosY: Number(e.target.value) }))}
                      className="w-full accent-rose-500 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* STEP 5: 9:16 LAYOUT TEMPLATES & COLOR THEMES */}
            <div className="bg-[#12151B] border border-[#232832] rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-rose-600/20 text-rose-500 font-bold text-xs flex items-center justify-center border border-rose-500/30">
                    4
                  </span>
                  <h2 className="font-semibold text-sm tracking-wide text-white uppercase font-['Oswald']">
                    Layout Templates & Color Themes
                  </h2>
                </div>
              </div>

              {/* Template Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {TEMPLATES.map(t => (
                  <button
                    key={t.id}
                    onClick={() => setConfig(prev => ({ ...prev, template: t.id }))}
                    className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                      config.template === t.id
                        ? 'bg-rose-950/40 border-rose-500 ring-1 ring-rose-500/50'
                        : 'bg-[#151920] border-[#29303D] hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xl mb-1">{t.icon}</div>
                    <p className="text-xs font-bold text-white">{t.name}</p>
                    <p className="text-[10px] text-slate-400 line-clamp-1">{t.desc}</p>
                  </button>
                ))}
              </div>

              {/* Theme & Accents Palette */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#232832]">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-2">Panel Theme</label>
                  <div className="flex bg-[#0B0D10] border border-[#2A313C] rounded-lg p-1 text-xs">
                    <button
                      onClick={() => setConfig(prev => ({ ...prev, panelTheme: 'dark', bgColor: '#0B0D10' }))}
                      className={`flex-1 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                        config.panelTheme === 'dark' ? 'bg-[#1E2530] text-white shadow' : 'text-slate-400'
                      }`}
                    >
                      Dark
                    </button>
                    <button
                      onClick={() => setConfig(prev => ({ ...prev, panelTheme: 'obsidian', bgColor: '#050608' }))}
                      className={`flex-1 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                        config.panelTheme === 'obsidian' ? 'bg-[#1E2530] text-white shadow' : 'text-slate-400'
                      }`}
                    >
                      Obsidian
                    </button>
                    <button
                      onClick={() => setConfig(prev => ({ ...prev, panelTheme: 'light', bgColor: '#FAFAF8' }))}
                      className={`flex-1 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                        config.panelTheme === 'light' ? 'bg-white text-slate-900 shadow' : 'text-slate-400'
                      }`}
                    >
                      Light
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-2">Accent Color</label>
                  <div className="flex items-center gap-2">
                    {ACCENT_COLORS.map(c => (
                      <button
                        key={c.hex}
                        onClick={() => setConfig(prev => ({ ...prev, accentColor: c.hex }))}
                        className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                          config.accentColor === c.hex ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#12151B]' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                      />
                    ))}
                    <input
                      type="color"
                      value={config.accentColor}
                      onChange={e => setConfig(prev => ({ ...prev, accentColor: e.target.value }))}
                      className="w-7 h-7 rounded-full bg-transparent border-0 cursor-pointer"
                      title="Custom Color"
                    />
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* RIGHT PREVIEW COLUMN (5 COLS) */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
            <div className="bg-[#12151B] border border-[#232832] rounded-xl p-5 shadow-lg">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-bold text-xs uppercase tracking-wider text-slate-300 font-['Oswald']">
                    Live 9:16 Canvas · 1080×1920
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleCopyImageToClipboard}
                    className="p-1.5 rounded-md bg-[#1B2028] hover:bg-[#242B36] text-slate-300 text-xs border border-[#2E3542] transition-colors cursor-pointer"
                    title="Copy image to clipboard"
                  >
                    {copiedImage ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={renderCanvas}
                    className="p-1.5 rounded-md bg-[#1B2028] hover:bg-[#242B36] text-slate-300 text-xs border border-[#2E3542] transition-colors cursor-pointer"
                    title="Force Redraw"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Canvas Visual Frame */}
              <div className="bg-black rounded-lg p-2 border border-[#232832] flex justify-center items-center shadow-inner overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={1080}
                  height={1920}
                  className="w-full max-w-[280px] sm:max-w-[320px] aspect-[9/16] rounded-md shadow-2xl block select-none cursor-grab active:cursor-grabbing"
                />
              </div>

              {/* Download & Export Action Bar */}
              <div className="space-y-2.5 mt-4">
                <button
                  onClick={handleDownloadPng}
                  className="w-full flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm py-3 px-4 rounded-xl shadow-lg shadow-rose-600/20 transition-all active:scale-95 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download High-Res 1080×1920 PNG</span>
                </button>

                <button
                  onClick={handleDownloadAndCopySeo}
                  className="w-full flex items-center justify-center gap-2 bg-[#1C222C] hover:bg-[#262E3B] text-slate-200 font-semibold text-xs py-2.5 px-4 rounded-xl border border-[#2F3746] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-rose-400" />
                  <span>Download Image + Copy YouTube SEO Pack</span>
                </button>
              </div>
            </div>
          </div>

        </div>
      </main>

      {/* CHANNEL MANAGEMENT MODAL */}
      {showChannelModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#14181F] border border-[#2A313C] rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-[#242A35] pb-3">
              <h3 className="font-bold text-base text-white uppercase tracking-wide font-['Oswald']">
                Channel Branding & Badges
              </h3>
              <button
                onClick={() => setShowChannelModal(false)}
                className="text-slate-400 hover:text-white text-lg font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Existing Channels List */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Active Channels
              </label>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {channels.map(chan => (
                  <div
                    key={chan.id}
                    onClick={() => setActiveChannelId(chan.id)}
                    className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-all ${
                      chan.id === activeChannelId
                        ? 'bg-rose-950/30 border-rose-500/60 text-white'
                        : 'bg-[#0E1116] border-[#252C37] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {chan.logo ? (
                        <img src={chan.logo} alt={chan.name} className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white">
                          {chan.name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-semibold leading-tight">{chan.name}</p>
                        {chan.handle && <p className="text-[11px] text-slate-400">{chan.handle}</p>}
                      </div>
                    </div>

                    <button
                      onClick={e => handleDeleteChannel(chan.id, e)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                      title="Delete channel"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Create Channel Form */}
            <div className="pt-3 border-t border-[#242A35] space-y-3">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Add New Channel
              </label>
              <input
                type="text"
                placeholder="Channel Name (e.g. Kun Yangiliklari)"
                value={newChannelName}
                onChange={e => setNewChannelName(e.target.value)}
                className="w-full bg-[#0E1116] border border-[#252C37] rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-rose-500"
              />
              <input
                type="text"
                placeholder="Handle / Username (optional, e.g. @kun_uz)"
                value={newChannelHandle}
                onChange={e => setNewChannelHandle(e.target.value)}
                className="w-full bg-[#0E1116] border border-[#252C37] rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-rose-500"
              />

              {/* Logo Upload */}
              <label className="block border border-dashed border-[#2E3644] hover:border-slate-400 rounded-lg p-3 text-center cursor-pointer transition-colors bg-[#0E1116]">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setNewChannelLogo(reader.result as string);
                    reader.readAsDataURL(file);
                  }}
                />
                {newChannelLogo ? (
                  <div className="flex items-center justify-center gap-2">
                    <img src={newChannelLogo} alt="Logo" className="w-8 h-8 rounded-full object-cover" />
                    <span className="text-xs text-white font-medium">Logo selected</span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Upload Channel Logo Avatar (Click)</span>
                )}
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setShowChannelModal(false)}
                  className="flex-1 py-2.5 bg-[#1C222C] hover:bg-[#252C38] text-xs font-semibold text-slate-300 rounded-lg transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={handleCreateChannel}
                  disabled={!newChannelName.trim()}
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white rounded-lg transition-colors cursor-pointer"
                >
                  Save Channel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INSTALL APP MODAL */}
      {showInstallModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#14181F] border border-[#2B3342] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-600/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base font-['Oswald'] tracking-wide uppercase">
                    Install Standalone Mobile App
                  </h3>
                  <p className="text-xs text-slate-400">Bina Chrome Bar Ke Direct Fullscreen App</p>
                </div>
              </div>
              <button
                onClick={() => setShowInstallModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-slate-200">
              {deferredInstallPrompt && (
                <button
                  onClick={() => {
                    deferredInstallPrompt.prompt();
                    deferredInstallPrompt.userChoice.then((c: any) => {
                      if (c.outcome === 'accepted') {
                        setDeferredInstallPrompt(null);
                      }
                      setShowInstallModal(false);
                    });
                  }}
                  className="w-full py-3 bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-bold text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer ring-1 ring-rose-400"
                >
                  <Smartphone className="w-4 h-4" /> 1-Click Install Standalone App
                </button>
              )}

              {/* Android Instructions */}
              <div className="bg-[#0B0D10] border border-[#262E3B] rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2 font-bold text-rose-400">
                  <span>🤖 Chrome se Standalone App Banane Ka Tareeqa:</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed pl-1">
                  <li>Chrome mein upar right corner par <strong className="text-white">3 Dots (⋮)</strong> dabayein.</li>
                  <li>Menu mein se <strong className="text-rose-400 font-bold">"Install app"</strong> ya <strong className="text-white">"Add to Home screen"</strong> select karein.</li>
                  <li>Agar pop-up aaye to <strong className="text-white">"Install"</strong> par click karein.</li>
                </ol>
                <p className="text-[11px] text-amber-400/90 pt-1">
                  💡 Note: Agar pehle se "Shortcut" bana hua tha to us purane icon ko home screen se delete karke dobara "Install app" karein taake yeh Chrome ke baghair open ho.
                </p>
              </div>

              {/* iPhone / Safari Instructions */}
              <div className="bg-[#0B0D10] border border-[#262E3B] rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sky-400">
                  <span>🍏 iPhone / Safari:</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-300 leading-relaxed pl-1">
                  <li>Niche <strong className="text-white">Share Button (⬆️)</strong> dabayein.</li>
                  <li>Scroll karke <strong className="text-white">"Add to Home Screen" (+)</strong> select karein.</li>
                  <li>Upar right me <strong className="text-white">"Add"</strong> par click karein.</li>
                </ol>
              </div>
            </div>

            <button
              onClick={() => setShowInstallModal(false)}
              className="w-full py-2.5 bg-[#1B2028] hover:bg-[#252C38] border border-[#2E3542] text-xs font-bold text-white rounded-lg transition-colors cursor-pointer"
            >
              Close / Band Karein
            </button>
          </div>
        </div>
      )}

      {/* Floating Notification Toast */}
      {copyToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-rose-600 text-white font-bold text-xs px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2 animate-bounce">
          <Check className="w-4 h-4" />
          <span>{copyToast}</span>
        </div>
      )}
    </div>
  );
}
