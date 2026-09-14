# Logo Fit and Asset Regression Plan

## Scope
Standardize the university crest across the public header, homepage hero, signed-in sidebar, student-card preview, browser icons, launcher icons, and social-share artwork. No business logic, navigation, permissions, or document-generation behavior changes.

## Implementation
1. **Canonical visible logo**
   - Replace scale-based cropping with one explicit crest crop derived from the transparent source artwork.
   - Give the shared logo component stable square dimensions at compact, header, form, and hero sizes.
   - Keep the white plate circular and aligned to the crest edge at phone and desktop breakpoints.
   - Route the student-card preview through the shared logo component instead of its direct image.

2. **Browser, launcher, and share assets**
   - Regenerate 16, 32, 48, and 64px browser icons from the crest’s real alpha bounds, preserving transparent corners and avoiding extra transparent padding.
   - Regenerate Apple and launcher icons with the solid background required by those platforms, centered from the same canonical crop.
   - Regenerate the social-share image from the same crop so its crest is centered and consistently scaled.
   - Keep manifest and page metadata references unchanged unless an asset reference is missing.

3. **Regression protection**
   - Add a small automated image test that verifies browser icons contain transparent corners, the visible crest nearly fills its intended bounds, and launcher/share assets remain centered.
   - Add a Playwright screenshot assertion covering the public top bar and hero at phone and desktop widths.
   - Verify the signed-in sidebar and student card when an authenticated preview session is available; otherwise validate their shared markup and automated geometry checks.

## Acceptance checks
- White circles remain square, circular, and visually centered at every configured size.
- Crest-to-circle spacing is consistent in the top bar, hero, sidebar, student card, and public pages.
- Browser icons have real transparency and no unnecessary outer margin.
- Launcher icons retain platform-safe solid backgrounds without off-center artwork.
- Social-share artwork uses the corrected crop.
- Focused tests, type checks, build, and phone/desktop screenshots pass.
