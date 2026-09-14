# PIU Visual Identity Alignment Plan

## Goal
Apply the supplied visual identity guide consistently across the public website, admissions screens, signed-in dashboards, and student mobile web experience without changing business logic, permissions, routes, or approved institutional content.

## Source-of-truth rules
- Use the guide for visual identity only: logo treatment, colors, typography, buttons, fields, icons, cards, charts, and footer styling.
- Keep the project’s verified institutional names, contact details, faculties, admissions facts, and bilingual copy. Sample facts shown inside the guide are not content sources.
- Preserve Arabic-first RTL behavior, English support, light/dark themes, accessibility, and reduced-motion behavior.

## Logo policy
- Browser tab icon: use the official mark with a fully transparent background and transparent outer corners.
- Every visible logo in the website, dashboard, admissions screens, mobile web app, and generated university documents: place the logo on a clean white plate.
- Preserve the official safe area around the mark and never crop, stretch, recolor, or distort it.
- Keep installed-app icons platform-safe: standard launcher icons may retain their required solid background, while the browser favicon remains transparent.

## Implementation
1. **Brand foundation**
   - Confirm the shared tokens against the guide: deep royal blue `#003366`, academic red `#CC0000`, white, light gray `#CCCCCC`, and dark gray `#444444`.
   - Keep Cairo for Arabic and Roboto for English/body copy.
   - Reconcile chart tokens with the guide’s blue, cyan, orange, and red data palette.

2. **Shared logo treatment**
   - Update the single shared logo component to provide the white plate and required exclusion zone in every visible placement.
   - Check header, footer, homepage, admissions/auth, sidebar, assistant, pending screen, student card, and mobile header usage.
   - Rebuild the 64px favicon from the official transparent mark with no background.
   - Verify the root document points only to the transparent favicon.

3. **Shared interface components**
   - Align primary actions to royal blue and secondary/prominent actions to academic red.
   - Standardize normal, hover, pressed, disabled, and focus states.
   - Align fields with neutral borders, blue focus treatment, and red validation treatment.
   - Align cards to white surfaces, restrained corners/shadows, blue headings, red accents, and line-style icons.
   - Apply these through shared controls so public and signed-in screens stay consistent.

4. **Surface alignment**
   - Review public pages, admissions/auth, dashboard modules, and `/m` screens for local styles that bypass shared components or tokens.
   - Replace only conflicting visual treatments; preserve all page structure, content, workflows, and interactions.
   - Keep dark mode accessible while retaining the same blue/red identity.

5. **Charts and generated identity materials**
   - Verify dashboard charts use the guide’s ordered data palette.
   - Verify student-card and invoice visuals use the same logo plate, palette, and typography conventions.

## Validation
- Compare representative public, admissions, dashboard, and mobile screens in Arabic and English, light and dark modes.
- Check desktop and phone layouts for clipping, overflow, logo safe area, and readable contrast.
- Confirm the favicon has real alpha transparency; confirm visible logos have a white plate.
- Verify focus states, keyboard navigation, reduced motion, browser console, and production build.

## Deliverable
A unified PIU interface based on the supplied guide, with one centrally controlled visual system and the requested split logo treatment: transparent in the browser tab, white-backed everywhere visible in the product.
