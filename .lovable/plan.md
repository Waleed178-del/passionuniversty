# CMS blocks and cover-image editing

## Goal
Make existing page blocks reliably editable, and let authorized CMS editors change images for every news item, the homepage hero, the four homepage study tracks, and each faculty/program page.

## Implementation

### 1. Complete the existing CMS editing flow
- Keep the current Details and Blocks tabs, with the selected page reloaded whenever an editor opens a different item.
- Ensure the Blocks tab initializes from that page’s stored block document, saves through the existing permission-checked block service, and immediately refreshes the public content after saving.
- Preserve existing rich text, lists, calls to action, images, and bilingual fields while editing.

### 2. Add a reusable cover-image field
- Extract the existing image-library/upload picker into one shared CMS control.
- Add a nullable `featured_media_id` reference from CMS pages to the existing media library, while retaining `featured_image_url` as a compatibility fallback for existing news such as the RUR article.
- Add a Cover image area to the CMS editor for both pages and news, with preview, replace, library selection, upload, and remove actions.
- Require Arabic and English alternative text for newly uploaded images, using the current media rules.

### 3. Connect covers to public pages
- News cards and news detail views use the selected CMS cover first, then the current legacy image if no new cover is selected.
- Faculty/program pages (`program-*`) use the selected CMS cover in their existing top banner, with their current source image as fallback.
- The programs overview page uses its CMS cover in its existing top banner.
- No news image will be reintroduced into the homepage hero.

### 4. Make the homepage hero CMS-managed
- Add a dedicated bilingual Hero slides block with repeatable slides: image, Arabic/English title, Arabic/English subtitle, and ordering.
- Seed the block from the three current campus slides so the live appearance remains unchanged initially.
- Update the homepage slideshow to read this block, preserving its timing, controls, accessibility, and static-image fallback.

### 5. Make the homepage study tracks CMS-managed
- Add a dedicated Study tracks block containing the four current panels: Diploma, Bachelor’s, Master’s, and Doctorate.
- Each track will support an image plus bilingual name, credits, duration, and note fields; editors can reorder and update them.
- Seed the block with the existing translated track content and keep the current panel interaction and mobile layout.
- The programs catalogue and faculty/program records remain the source of truth for actual offered programs; this block controls only the homepage presentation.

### 6. Validation
- Apply the database reference and preserve all existing CMS rows and legacy cover URLs.
- Verify editing and saving an existing news item, a normal page block, homepage hero slides, homepage tracks, and a faculty cover.
- Check Arabic and English on desktop and phone sizes, including image previews, slideshow controls, track panels, and public fallbacks.
- Confirm the latest preview build and browser console are clean.

## Technical details
- Extend the existing versioned CMS block schema rather than creating a parallel editor.
- Resolve selected media through the existing private media library and signed/public-reference flow; never persist expiring signed URLs.
- Continue enforcing staff/super-admin access on the server and in database policies.
- Add the database change as a migration with the required grants and foreign-key behavior.
