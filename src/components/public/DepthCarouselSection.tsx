import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import DepthCarouselNew from '@/components/public/DepthCarouselNew';
import { Button } from '@/components/ui/button';

export interface CarouselItem {
  image: string;
  alt: string;
  title: string;
  body: string;
  cta: string;
  to: string;
  search?: Record<string, unknown>;
}

interface DepthCarouselSectionProps {
  items: CarouselItem[];
  title?: string;
  depth?: number;
  spread?: number;
  tilt?: number;
  perspective?: number;
  visibleCards?: number;
  falloff?: number;
  blur?: number;
}

export default function DepthCarouselSection({
  items,
  title,
  depth = 360,
  spread = 170,
  tilt = 30,
  perspective = 1400,
  visibleCards = 5,
  falloff = 0.2,
  blur = 6,
}: DepthCarouselSectionProps) {
  const { i18n } = useTranslation();
  const isRTL = i18n.language.startsWith('ar');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const carouselRef = useRef<{ navigateBy: (step: number) => void }>(null);

  const handleCarouselChange = (index: number) => {
    setIsTransitioning(true);
    setTimeout(() => {
      setActiveIndex(index);
      setIsTransitioning(false);
    }, 150);
  };

  const currentItem = items[activeIndex];

  const carouselElement = (
    <div className="flex items-center justify-center">
      <div style={{ height: '340px', position: 'relative', width: '100%', minHeight: '340px' }}>
        <DepthCarouselNew
          ref={carouselRef}
          items={items.map((item) => ({
            image: item.image,
            alt: item.alt,
          }))}
          cardWidth={480}
          cardHeight={300}
          depth={depth}
          spread={spread}
          tilt={tilt}
          tiltDirection={isRTL ? 'left' : 'right'}
          perspective={perspective}
          visibleCards={visibleCards}
          falloff={falloff}
          blur={blur}
          autoplay={true}
          autoplayDelay={8000}
          loop={true}
          radius={10}
          onChange={handleCarouselChange}
          showControls={false}
          showIndicators={false}
        />
      </div>
    </div>
  );

  const contentElement = (
    <div className="flex flex-col justify-center h-full">
      <div
        className={`transition-all duration-300 ${
          isTransitioning ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <h3 className="site-h3 text-brand-ink">{currentItem.title}</h3>

        <p className="site-body mt-4 text-ink">{currentItem.body}</p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Button asChild variant="brand" size="cta">
            <Link to={currentItem.to} search={currentItem.search as never}>
              {currentItem.cta}
            </Link>
          </Button>

          <Link
            to={currentItem.to}
            search={currentItem.search as never}
            className="inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-crimson hover:underline"
          >
            Learn More
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>

        <div className="mt-8 flex gap-6 items-center">
          <button
            onClick={() => carouselRef.current?.navigateBy(-1)}
            className="rounded-lg p-3 text-brand-ink hover:bg-brand/10 transition-colors"
            aria-label="Previous slide"
          >
            {isRTL ? <ChevronRight className="h-6 w-6" /> : <ChevronLeft className="h-6 w-6" />}
          </button>

          <div className="flex gap-2">
            {items.map((_, index) => (
              <button
                key={index}
                onClick={() => carouselRef.current?.navigateBy(index - activeIndex)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  index === activeIndex ? 'w-8 bg-brand' : 'w-2 bg-brand/30 hover:bg-brand/50'
                }`}
                aria-label={`Go to item ${index + 1}`}
              />
            ))}
          </div>

          <button
            onClick={() => carouselRef.current?.navigateBy(1)}
            className="rounded-lg p-3 text-brand-ink hover:bg-brand/10 transition-colors"
            aria-label="Next slide"
          >
            {isRTL ? <ChevronLeft className="h-6 w-6" /> : <ChevronRight className="h-6 w-6" />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <section className="bg-paper py-8 md:py-12">
      <div className="site-container">
        {title && <h2 className="site-h2 mb-8 text-center text-brand-ink">{title}</h2>}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {contentElement}
          {carouselElement}
        </div>
      </div>
    </section>
  );
}
