# PIU Invoice and Student Card Visual Identity Refresh

## Goal
Refresh the existing PDF exports without changing billing logic, permissions, document numbers, or database records.

- Make invoice PDFs visually similar in clarity and hierarchy to the supplied ShamCash receipt.
- Apply the university’s established visual identity to invoice PDFs and student ID cards.
- Keep every existing preview, single download, bulk download, ZIP export, and mobile API caller working through the same shared renderers.

## Visual direction

### Shared university identity
- Use the official PIU crest already bundled for document rendering.
- Replace the current maroon document color with the website identity:
  - Deep Royal Blue `#003366` for institutional headers and primary emphasis.
  - Academic Red `#CC0000` for a restrained accent line or status marker.
  - White document surface, dark neutral text, and light grey rules.
- Use generous white space, thin dividers, aligned label/value pairs, and consistent typography.
- Add a low-opacity crest watermark only where it does not reduce readability.
- Keep documents professional and print-safe; no gradients, decorative cards, or web-only effects.

## Invoice PDF

### Layout
1. **Institution header**
   - University crest and full university name.
   - “INVOICE” title and invoice number with strong visual hierarchy.
   - Thin blue/red identity rule inspired by the reference receipt’s divider.
2. **Invoice metadata**
   - Issued date, due date, and status in a compact aligned block.
3. **Student details**
   - Student name and student number, clearly separated from billing rows.
4. **Charge table**
   - Description, quantity, unit amount, and line total.
   - Proper column alignment, restrained row separators, and safe clipping/wrapping for long descriptions.
5. **Totals**
   - Subtotal, discount, paid amount, and outstanding balance.
   - Total/outstanding amount receives the strongest emphasis.
6. **Payment history and notes**
   - Preserve the existing payment rows and invoice notes.
   - Present only when data exists.
7. **Footer**
   - Computer-generated document statement, generation date, page number, and university identity.

### Behavior retained
- Existing invoice data remains authoritative; no totals are recalculated differently.
- Existing RLS and server authorization remain unchanged.
- Existing preview/download, bulk download, ZIP export, and mobile endpoint continue to call the same invoice renderer.
- Receipt styling is not changed in this pass unless a shared low-level helper must be adjusted safely.

## Student ID card

### PDF card
- Keep the exact CR80 physical dimensions and existing issuance/revocation rules.
- Redesign the front using the PIU crest, blue identity field, restrained red accent, white space, and clear type hierarchy.
- Show the same current fields: student name, program, student number, card number, issue date, and expiry date.
- Keep the photo area as the current controlled placeholder when no usable photo is available; do not invent or expose a photo.
- Add a subtle university-property/validity note without crowding the card.
- Ensure long names, programmes, and card numbers fit using measured truncation or dynamic text sizing.

### On-screen preview
- Update the student card preview to visually mirror the exported CR80 card.
- Use existing semantic design tokens so light/dark page themes remain correct while the physical card itself keeps fixed institutional print colors.

## Technical implementation
- Refactor the document drawing primitives in `src/lib/pdf-docs.server.ts` only as needed for the invoice layout.
- Refactor `drawCards` in `src/lib/id-cards.server.ts` for the new card design.
- Reuse the existing embedded crest asset; add a shared document-brand helper only if it removes duplication without broadening scope.
- Keep PDF generation on the current edge-compatible `pdf-lib` path.
- Do not alter schema, migrations, access rules, billing calculations, email delivery, or route contracts.
- Do not modify the supplied reference PDF or add its ShamCash branding to the product.

## Verification
- Generate representative invoice and card PDFs using controlled fixture data that covers:
  - normal and long student names;
  - multiple invoice lines and long descriptions;
  - paid, partially paid, and outstanding totals;
  - payment history and notes;
  - long programme/card identifiers.
- Render every generated PDF page to images and inspect for clipping, overlap, weak contrast, missing crest, incorrect ordering, and blank pages.
- Verify the student card remains CR80-sized and printable.
- Verify the on-screen card at desktop and phone widths.
- Run focused tests plus the project’s automatic build check, then inspect current diagnostics.

## Out of scope
- Receipt redesign.
- New invoice fields or billing rules.
- New student-photo upload/storage behavior.
- QR codes, barcodes, signatures, verification URLs, or card backs.
- Changes to permissions, roles, email attachments, or mobile API contracts.
