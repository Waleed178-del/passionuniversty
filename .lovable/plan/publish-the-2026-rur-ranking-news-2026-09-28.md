# Publish the 2026 RUR ranking news

## Outcome
Create one bilingual, published news article using the supplied Arabic and English copy and the uploaded ranking artwork.

## Execution
1. Store the uploaded artwork as a managed project asset and use its permanent URL as the article image.
2. Add a new `cms_pages` news record with:
   - a date-based `news-*` slug so it appears in the existing news feeds;
   - the supplied bilingual titles and full bodies;
   - concise bilingual excerpts for the homepage cards;
   - the uploaded artwork as the featured image;
   - publication timestamp set to the current date.
3. Update the existing public news displays to render featured images when present:
   - homepage featured-news area;
   - `/news` article list;
   - preserve the current layout for older articles without images.
4. Verify the public homepage and news page in Arabic and English, including image loading and mobile-safe layout.

## Content handling
- Keep the supplied claims and wording as provided; do not independently rewrite rankings or institutional claims.
- Preserve the existing legal institution-name source in application code; this article remains authored CMS content.
- If a record with the same slug already exists, update it rather than create a duplicate.

## Technical details
- No schema or access-control changes are needed.
- Use `featured_image_url` for the managed artwork and existing `body_ar`, `body_en`, `excerpt_ar`, and `excerpt_en` fields.
- The record will be publicly visible through the existing published-content policy.
