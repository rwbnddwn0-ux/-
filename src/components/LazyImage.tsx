import React, { useState, useEffect, useRef } from 'react';

interface LazyImageProps {
  src: string;
  alt?: string;
  className?: string;
  fallbackClass?: string;
  size?: 'thumb' | 'medium' | 'large';
}

function getOptimizedUnsplashUrl(url: string, size: 'thumb' | 'medium' | 'large'): string {
  if (!url || !url.includes('unsplash.com')) return url;
  
  let targetWidth = 600;
  let targetQuality = 75;
  
  if (size === 'thumb') {
    targetWidth = 150;
    targetQuality = 70;
  } else if (size === 'medium') {
    targetWidth = 500;
    targetQuality = 75;
  } else if (size === 'large') {
    targetWidth = 1000;
    targetQuality = 80;
  }

  try {
    const urlObj = new URL(url);
    urlObj.searchParams.set('w', targetWidth.toString());
    urlObj.searchParams.set('q', targetQuality.toString());
    urlObj.searchParams.set('auto', 'format');
    urlObj.searchParams.set('fit', 'crop');
    return urlObj.toString();
  } catch (e) {
    let optimized = url;
    optimized = optimized.replace(/w=\d+/, `w=${targetWidth}`);
    optimized = optimized.replace(/q=\d+/, `q=${targetQuality}`);
    return optimized;
  }
}

function getPlaceholderUnsplashUrl(url: string): string {
  if (!url || !url.includes('unsplash.com')) return '';
  
  try {
    const urlObj = new URL(url);
    urlObj.searchParams.set('w', '40');
    urlObj.searchParams.set('q', '15');
    urlObj.searchParams.set('auto', 'format');
    urlObj.searchParams.set('fit', 'crop');
    return urlObj.toString();
  } catch (e) {
    let placeholder = url;
    placeholder = placeholder.replace(/w=\d+/, 'w=40');
    placeholder = placeholder.replace(/q=\d+/, 'q=15');
    return placeholder;
  }
}

export default function LazyImage({ src, alt = '', className = '', fallbackClass = '', size = 'medium' }: LazyImageProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const [placeholderLoaded, setPlaceholderLoaded] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const imgRef = useRef<HTMLDivElement | null>(null);

  const optimizedSrc = getOptimizedUnsplashUrl(src, size);
  const placeholderSrc = getPlaceholderUnsplashUrl(src);

  useEffect(() => {
    // Reset load and error states when src changes
    setIsLoaded(false);
    setPlaceholderLoaded(false);
    setHasFailed(false);

    if (!src) {
      setHasFailed(true);
      return;
    }

    // Safety timeout: If intersection observer doesn't fire in 1000ms (common in iframe/nested scrolling), load anyway
    const safetyTimeout = setTimeout(() => {
      setIsInView(true);
    }, 1000);

    // Check if browser supports IntersectionObserver
    if (!('IntersectionObserver' in window)) {
      setIsInView(true);
      clearTimeout(safetyTimeout);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          clearTimeout(safetyTimeout);
          observer.disconnect();
        }
      },
      {
        rootMargin: '350px', // aggressive pre-fetching
        threshold: 0.01,
      }
    );

    if (imgRef.current) {
      observer.observe(imgRef.current);
    }

    return () => {
      clearTimeout(safetyTimeout);
      observer.disconnect();
    };
  }, [src]);

  // Handle image load error
  const handleImageError = () => {
    console.warn(`[LazyImage] Failed to load image: ${src}. Displaying elegant fallback cover.`);
    setHasFailed(true);
  };

  return (
    <div ref={imgRef} className={`relative overflow-hidden bg-zinc-950 ${className}`}>
      {/* 1. Elegant Fallback Cover when image fails to load or src is empty */}
      {hasFailed ? (
        <div className={`absolute inset-0 bg-gradient-to-br from-zinc-900 to-zinc-950 flex flex-col items-center justify-center p-3 select-none text-center ${fallbackClass}`}>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.07)_0%,transparent_70%)]" />
          <div className="border border-red-600/30 px-2 py-0.5 rounded text-[10px] text-red-500 font-bold uppercase tracking-wider mb-1 font-mono">
            חדשות 24
          </div>
          <span className="text-[11px] text-zinc-500 font-medium font-sans">
            התמונה לא זמינה
          </span>
        </div>
      ) : (
        <>
          {/* 2. Low-Res Blurred Placeholder (Loads instantly) */}
          {placeholderSrc && !isLoaded && (
            <div className="absolute inset-0 overflow-hidden">
              <img
                src={placeholderSrc}
                alt=""
                loading="lazy"
                decoding="async"
                onLoad={() => setPlaceholderLoaded(true)}
                onError={handleImageError}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                  placeholderLoaded ? 'opacity-100 scale-105' : 'opacity-0'
                }`}
                referrerPolicy="no-referrer"
              />
              {/* CSS Backdrop-Filter overlay for ultra-smooth hardware-accelerated blur-up effect */}
              {placeholderLoaded && (
                <div className="absolute inset-0 backdrop-blur-md bg-zinc-950/20 transition-opacity duration-500" />
              )}
            </div>
          )}

          {/* 3. Standard Skeleton Shimmer when placeholder hasn't loaded yet */}
          {!isLoaded && !placeholderLoaded && (
            <div className={`absolute inset-0 bg-zinc-900/90 animate-pulse flex items-center justify-center ${fallbackClass}`}>
              <div className="w-5 h-5 rounded-full border-2 border-zinc-700 border-t-red-600 animate-spin" />
            </div>
          )}
          
          {/* 4. Actual High-Res Image (Loaded when in view or via safety timeout) */}
          {isInView && (
            <img
              src={optimizedSrc}
              alt={alt}
              loading="lazy"
              decoding="async"
              onLoad={() => setIsLoaded(true)}
              onError={handleImageError}
              className={`w-full h-full object-cover transition-all duration-500 absolute inset-0 ${
                isLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
              }`}
              referrerPolicy="no-referrer"
            />
          )}
        </>
      )}
    </div>
  );
}
