# Homepage and Programs: new interactive sections

Build the five sections from the brief. The text, numbers and links stay the same as today. Only the layout and motion change.

## 1. Hero slideshow
- Rotates on its own every 7s and pauses on hover or focus. Dots and arrows jump to a slide right away with a 700ms crossfade.
- Slide 1 is the current photo with the headline and CTA. Other slides come from published news items that have a featured image, so no new content is made up.
- Every image sits in a fixed-size frame with the same dark overlay, so text stays readable and the page doesn't jump while images load.

## 2. The PIU Difference as stacked cards
- The five pillars become a deck. The front card is full size, and the cards behind it step back in size and fade. Moving next or previous shifts each card one position smoothly, and nothing spills outside the deck's box.
- The title, text and link beside the deck change at the same moment as the cards (500ms).
- Each card shows its icon art in a fixed 4:3 frame, so nothing gets cropped unevenly.

## 3. Study tracks as sliding panels
- The four tracks (diploma, bachelor's, master's, doctorate) sit side by side. Collapsed panels show a vertical label. Clicking, hovering or tabbing to a panel widens it to show credit hours, duration and the action buttons.
- The width change is animated with a single active-panel value, so quick hovers or clicks can't overlap or pop.
- On phones the panels stack vertically as an accordion.

## 4. Rotating news cards
- The same three latest posts. Every 8s they rotate one step clockwise: the featured card moves into the queue and the next card becomes featured. This pauses on hover.
- Every card uses its image with a dark overlay. Cards without an image get a navy pattern instead of a flat block.
- Titles and dates fade in place, and their space is reserved so the text doesn't jump.

## 5. Programs page grid and pop-up
- The program list uses an even auto-fill grid (at least 320px per card). Hovering lifts a card with a shadow and doesn't change its size.
- Clicking a card opens a pop-up with a blurred background that locks page scrolling. It has four sections: Overview, Career Paths, Study Curriculum and Admission Requirements. Any section with no stored data shows "not yet published" instead of made-up text.
- The existing program page stays available through a "Full page" link.

## Technical notes
- New files: `home/HeroCarousel.tsx`, `home/DifferenceDeck.tsx`, `home/TrackAccordion.tsx`, plus rewrites of `NewsStrip.tsx` and the grid in `programs-info.index.tsx`, and a new `ProgramDetailDialog.tsx` built on shadcn Dialog.
- Motion uses CSS transitions only, with no new library. All motion is turned off for users who set their device to reduce motion. Everything works in RTL and uses the existing color and style settings.
