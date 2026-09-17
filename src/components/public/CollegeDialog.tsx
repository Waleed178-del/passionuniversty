import { useRef, useCallback, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { CustomEase } from 'gsap/CustomEase';
import './CollegeDialog.css';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(useGSAP, CustomEase);
  if (!(CustomEase as unknown as { get: (name: string) => unknown }).get('annnimate')) {
    CustomEase.create('annnimate', 'M0,0 C0.3,0.9 0.1,1 1,1');
    CustomEase.create('annnimateInOut', 'M0,0 C0.7,0 0.16,1 1,1');
  }
}

// Overlay tint + blur endpoints. Element opacity stays 1 the whole time -
// fading a backdrop-filter element's own opacity washes the blur out.
const OVERLAY_TINT = 'rgba(10, 10, 10, 0.2)';
const OVERLAY_TINT_OFF = 'rgba(10, 10, 10, 0)';
const OVERLAY_BLUR = '6px';
const ENTER_DISTANCE = 128;
// The exit is its own, quicker leg: half the travel, dropping away.
const EXIT_DISTANCE = 64;

export interface CollegeDialogImage {
  src: string;
  alt: string;
}

export interface CollegeDialogDurationRow {
  name: string;
  credits: string;
  duration: string;
  note: string;
}

export interface CollegeDialogContent {
  sheetTitle: string;
  sheetText: string;
  overviewLabel?: string;
  overview?: string;
  actionLabel: string;
  listLabel?: string;
  listItems: string[];
  requirementsLabel?: string;
  requirementItems?: string[];
  careersLabel?: string;
  careersText?: string;
  sheetImage?: CollegeDialogImage;
  durationLabel?: string;
  durationRows?: CollegeDialogDurationRow[];
}

interface CollegeDialogProps extends CollegeDialogContent {
  open: boolean;
  onClose: () => void;
  onAction?: () => void;
  duration?: number;
  ease?: string;
}

/**
 * CollegeDialog — a tall bottom-anchored dialog: the page dims and blurs
 * behind it, the dialog rises in with a fast fade, and a gradient band
 * follows a beat behind. Controlled via `open`/`onClose`; the trigger lives
 * outside this component (the masonry card).
 */
export default function CollegeDialog({
  open,
  onClose,
  onAction,
  duration = 0.55,
  ease = 'annnimate',
  sheetTitle,
  sheetText,
  overviewLabel,
  overview,
  actionLabel,
  listLabel,
  listItems,
  requirementsLabel,
  requirementItems,
  careersLabel,
  careersText,
  sheetImage,
  durationLabel,
  durationRows,
}: CollegeDialogProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const gradientRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const sheetScrollRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const titleInnerRef = useRef<HTMLHeadingElement>(null);

  const isOpenRef = useRef(false);
  const scrollLockedRef = useRef(false);
  const liveTlRef = useRef<gsap.core.Timeline | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const titleName = (sheetTitle || 'details').trim() || 'details';

  const lockScroll = useCallback(() => {
    if (scrollLockedRef.current) return;
    scrollLockedRef.current = true;
    document.body.style.overflow = 'hidden';
  }, []);

  const unlockScroll = useCallback(() => {
    if (!scrollLockedRef.current) return;
    scrollLockedRef.current = false;
    document.body.style.overflow = '';
  }, []);

  const setOpenAria = useCallback((isOpen: boolean) => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
    if (isOpen) sheet.removeAttribute('inert');
    else sheet.setAttribute('inert', '');
  }, []);

  const { contextSafe } = useGSAP({ scope: rootRef });

  // Open and close are deliberately ASYMMETRIC (different travel and speed),
  // so they are paired builds rather than one reversed timeline. Every tween
  // is a .to() from the LIVE values, and killLive() stops whatever is in
  // flight first - that is what makes rapid open/close interruptible.
  const killLive = contextSafe(() => {
    if (liveTlRef.current) {
      liveTlRef.current.kill();
      liveTlRef.current = null;
    }
    gsap.killTweensOf([overlayRef.current, modalRef.current, gradientRef.current].filter(Boolean) as gsap.TweenTarget[]);
  });

  const onOpenSettle = useCallback(() => {
    liveTlRef.current = null;
    if (document.hasFocus()) closeBtnRef.current?.focus();
  }, []);

  const onCloseSettle = useCallback(() => {
    liveTlRef.current = null;
    unlockScroll();
    rootRef.current?.classList.remove('is-open');
    // Re-park for the next enter while invisible: the exit only travelled
    // half the enter distance, so the enter start position is reset here.
    gsap.set(modalRef.current, { y: ENTER_DISTANCE });
    if (gradientRef.current) gsap.set(gradientRef.current, { yPercent: 30 });
    if (document.hasFocus()) lastFocusedRef.current?.focus?.();
  }, [unlockScroll]);

  const openSheet = contextSafe(() => {
    if (isOpenRef.current) return liveTlRef.current;
    isOpenRef.current = true;
    lastFocusedRef.current = document.activeElement as HTMLElement;
    killLive();
    rootRef.current?.classList.add('is-open');
    setOpenAria(true);
    lockScroll();
    if (sheetScrollRef.current) sheetScrollRef.current.scrollTop = 0;

    try {
      const tl = gsap.timeline({
        defaults: { ease, force3D: true },
        onComplete: onOpenSettle,
      });
      tl.to(overlayRef.current, {
        '--fdg-blur': OVERLAY_BLUR,
        backgroundColor: OVERLAY_TINT,
        duration: duration * 0.6,
      } as gsap.TweenVars, 0);
      tl.to(modalRef.current, { y: 0, duration }, 0);
      tl.to(modalRef.current, { autoAlpha: 1, duration: duration * 0.45 }, 0);
      if (gradientRef.current) {
        tl.to(gradientRef.current, { yPercent: 0, autoAlpha: 1, duration: duration * 0.9 }, 0.1);
      }
      liveTlRef.current = tl;
      return tl;
    } catch (err) {
      // Animation failed for some reason — force the dialog visible via
      // plain style writes rather than leaving it invisible-but-"open"
      // (scroll locked, nothing on screen). Surfaced loudly so the real
      // cause shows up in the console next time this happens.
      console.error('[CollegeDialog] open animation failed, forcing visible:', err);
      if (overlayRef.current) {
        overlayRef.current.style.backgroundColor = OVERLAY_TINT;
      }
      if (modalRef.current) {
        gsap.set(modalRef.current, { y: 0, autoAlpha: 1 });
      }
      onOpenSettle();
      return null;
    }
  });

  const closeSheet = contextSafe(() => {
    if (!isOpenRef.current) return liveTlRef.current;
    isOpenRef.current = false;
    killLive();
    setOpenAria(false);

    const tl = gsap.timeline({
      defaults: { ease: 'annnimateInOut', force3D: true },
      onComplete: onCloseSettle,
    });
    tl.to(modalRef.current, { y: EXIT_DISTANCE, duration: duration * 0.4 }, 0);
    tl.to(modalRef.current, { autoAlpha: 0, duration: duration * 0.32 }, 0);
    tl.to(overlayRef.current, {
      '--fdg-blur': '0px',
      backgroundColor: OVERLAY_TINT_OFF,
      duration: duration * 0.4,
    } as gsap.TweenVars, 0);
    if (gradientRef.current) {
      tl.to(gradientRef.current, { yPercent: 30, autoAlpha: 0, duration: duration * 0.35 }, 0);
    }
    liveTlRef.current = tl;
    return tl;
  });

  const handleCloseClick = useCallback(() => onClose(), [onClose]);

  const handleModalClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isOpenRef.current && sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
        onClose();
      }
    },
    [onClose]
  );

  useGSAP(
    () => {
      // React StrictMode double-invokes effects in dev: mount, revert, remount.
      // This setup effect re-runs on that remount and re-forces the closed
      // visual state (below) — isOpenRef must be re-synced to match here,
      // otherwise a stale `true` from the first invocation permanently blocks
      // the real openSheet() call that follows from the [open] effect.
      isOpenRef.current = false;
      sheetRef.current?.setAttribute('role', 'dialog');
      sheetRef.current?.setAttribute('aria-modal', 'true');
      setOpenAria(false);

      gsap.set(overlayRef.current, { '--fdg-blur': '0px', backgroundColor: OVERLAY_TINT_OFF } as gsap.TweenVars);
      gsap.set(modalRef.current, { y: ENTER_DISTANCE, autoAlpha: 0 });
      if (gradientRef.current) gsap.set(gradientRef.current, { yPercent: 30, autoAlpha: 0 });

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.globalTimeline.timeScale(20);
      });

      return () => {
        mm.revert();
        if (liveTlRef.current) liveTlRef.current.kill();
      };
    },
    { scope: rootRef, dependencies: [] }
  );

  // Controlled: the `open` prop is the single source of truth. All internal
  // triggers (Escape, backdrop click, close button) call onClose() and let
  // this effect drive the actual animation. Declared after the useGSAP setup
  // above so the initial gsap.set() (hidden/off-screen) always commits first
  // — useGSAP uses useLayoutEffect internally, so it fires before this plain
  // useEffect regardless, but the ordering here keeps intent obvious too.
  useEffect(() => {
    if (open) openSheet();
    else closeSheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpenRef.current) onClose();
      // Focus trap: while open the sheet is a modal dialog, so Tab cycles
      // within it instead of escaping to the page behind.
      if (e.key === 'Tab' && isOpenRef.current) {
        const sheet = sheetRef.current;
        if (!sheet) return;
        const focusables = sheet.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!sheet.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeydown);
    return () => document.removeEventListener('keydown', onKeydown);
  }, [onClose]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) gsap.globalTimeline.pause();
      else gsap.globalTimeline.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <div
      ref={rootRef}
      className="fdg_root"
      data-anm-duration={duration}
      data-anm-ease={ease}
      // PageTransition's scroll-reveal applies a transform to every direct
      // child of the page content until it first scrolls into view - this
      // root is mounted at the bottom of the route, well below the cards
      // that open it, so it can still be un-revealed (transformed) when
      // opened. A transformed ancestor becomes a containing block for
      // position: fixed descendants, which broke .fdg_modal's viewport
      // anchoring and made the dialog pop up at its DOM position on the
      // page instead of pinned to the bottom of the screen.
      data-no-reveal
    >
      <div ref={overlayRef} className="fdg_overlay" />

      <div ref={modalRef} className="fdg_modal" onClick={handleModalClick}>
        <div ref={gradientRef} className="fdg_gradient fdg_panel_gradient" />
        <div className="fdg_panel">
          <section ref={sheetRef} className="fdg_sheet" aria-label={titleName} aria-hidden="true">
            <button
              ref={closeBtnRef}
              type="button"
              className="fdg_close"
              aria-label="Close dialog"
              onClick={handleCloseClick}
            >
              <svg className="fdg_glyph" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M4 4L12 12M12 4L4 12"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            <div ref={sheetScrollRef} className="fdg_sheet_inner">
              <div className="fdg_sheet_grid">
                <div className="fdg_sheet_main">
                  <div className="fdg_title_mask">
                    <h2 ref={titleInnerRef} className="fdg_sheet_title">
                      {sheetTitle}
                    </h2>
                  </div>
                  <p className="fdg_sheet_text">{sheetText}</p>
                  {overview && (
                    <>
                      {overviewLabel && (
                        <h3 className="fdg_side_label fdg_overview_label">{overviewLabel}</h3>
                      )}
                      <p className="fdg_sheet_text fdg_sheet_overview">{overview}</p>
                    </>
                  )}
                  <div className="fdg_actions">
                    <button type="button" className="fdg_btn fdg_btn_primary" onClick={onAction}>
                      {actionLabel}
                    </button>
                  </div>
                  {sheetImage && (
                    <div className="fdg_action_media">
                      <img
                        className="fdg_sheet_img"
                        src={sheetImage.src}
                        alt={sheetImage.alt}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  )}
                </div>
                <div className="fdg_side">
                  {careersText && (
                    <div className="fdg_careers_card">
                      {careersLabel && <h3 className="fdg_careers_card_label">{careersLabel}</h3>}
                      <p className="fdg_careers_card_text">{careersText}</p>
                    </div>
                  )}
                  {listLabel && <h3 className="fdg_side_label">{listLabel}</h3>}
                  <ul className="fdg_list">
                    {listItems.map((item, i) => (
                      <li
                        key={item}
                        className={`fdg_list_item${i === listItems.length - 1 ? ' fdg_list_item_last' : ''}`}
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                  {requirementItems && requirementItems.length > 0 && (
                    <>
                      {requirementsLabel && (
                        <h3 className="fdg_side_label fdg_side_label_spaced">{requirementsLabel}</h3>
                      )}
                      <ul className="fdg_list">
                        {requirementItems.map((item, i) => (
                          <li
                            key={item}
                            className={`fdg_list_item${i === requirementItems.length - 1 ? ' fdg_list_item_last' : ''}`}
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </div>

              {durationRows && durationRows.length > 0 && (
                <div className="fdg_duration">
                  {durationLabel && <h3 className="fdg_duration_label">{durationLabel}</h3>}
                  <div className="fdg_duration_grid">
                    {durationRows.map((row) => (
                      <div key={row.name} className="fdg_duration_card">
                        <p className="fdg_duration_name">{row.name}</p>
                        <p className="fdg_duration_meta">{row.credits}</p>
                        <p className="fdg_duration_meta">{row.duration}</p>
                        <p className="fdg_duration_note">{row.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
