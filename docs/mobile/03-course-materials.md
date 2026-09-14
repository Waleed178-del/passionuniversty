# 3 — Course materials and downloads

Added and verified 2026-09-14. This is the capability the app most depends on,
so it has its own document.

## 3.1 Two calls

```
GET /api/mobile/v1/courses/{courseId}/materials
GET /api/mobile/v1/courses/{courseId}/materials/{materialId}/download
```

Both require the bearer token. Access is granted to staff, the course
instructor, and students with an active enrolment in that course — anyone else
gets `forbidden`.

## 3.2 Listing

`GET /api/mobile/v1/courses/{courseId}/materials`

```json
{
  "ok": true,
  "data": {
    "items": [
      {
        "id": "ffbca969-…",
        "unit": "Unit 1",
        "order": 1,
        "type": "text",
        "title": "الوحدة 1 — مقدمة",
        "body": "Reading material for unit 1.",
        "videoUrl": null,
        "createdAt": "2026-09-13T09:35:55.577Z",
        "file": null
      },
      {
        "id": "c0697f12-…",
        "unit": "Unit 5",
        "order": 5,
        "type": "file",
        "title": "محاضرة الأسبوع الخامس",
        "body": null,
        "videoUrl": null,
        "createdAt": "2026-09-13T09:35:55.577Z",
        "file": {
          "fileName": "week5.pdf",
          "contentType": "application/pdf",
          "stored": true,
          "url": null,
          "downloadUrl": "/api/mobile/v1/courses/44444444-…/materials/c0697f12-…/download"
        }
      }
    ],
    "page": 1, "pageSize": 5, "total": 5
  }
}
```

Rules the app must follow:

- Items arrive in teaching order (`order`); group them by `unit` on screen.
- `title` follows `Accept-Language`, with the other language as fallback.
- `body` is the readable lesson text — this is what may be cached for offline
  reading.
- `file: null` means a text-only lesson. Show no download affordance.
- `file.stored: true` → the file lives in protected storage. **Do not** try to
  open anything yourself; call `file.downloadUrl`.
- `file.stored: false` → `file.url` is an ordinary web link; open it in the
  browser.
- `videoUrl`, when present, is a link to play, not a file to download.

## 3.3 Downloading

`GET …/materials/{materialId}/download`

```json
{
  "ok": true,
  "data": {
    "id": "c0697f12-…",
    "title": "محاضرة الأسبوع الخامس",
    "fileName": "week5.pdf",
    "contentType": "application/pdf",
    "kind": "signed-url",
    "url": "https://…/storage/v1/object/sign/media/course/…/week5.pdf?token=…",
    "expiresIn": 900
  }
}
```

- `kind: "signed-url"` — a temporary private link valid for `expiresIn` seconds
  (15 minutes). Start the download immediately; if it fails, call this endpoint
  again for a fresh link. Never persist the link, never log it, never share it.
- `kind: "external-url"` — a public link with `expiresIn: null`; open it
  directly.
- File bytes never pass through the API, so large lecture files download at full
  storage speed and can be resumed by the platform downloader.
- `not_found` means the file is no longer stored (or the material id is wrong);
  `forbidden` means the caller may not read it. The two are kept apart on
  purpose so the app can show the right copy.

Suggested client flow:

```
list materials  →  user taps a file item
                →  GET …/download
                →  platform downloader saves to app documents
                →  open with the system viewer
```

## 3.4 Verified on 2026-09-14

Against the live preview with an enrolled student account:

| Check | Result |
| --- | --- |
| No token → JSON, not HTML | `401 {"ok":false,…}` |
| Enrolled student lists materials | `200`, 4 lesson items in order |
| Stored PDF download | `signed-url`, then `HTTP 200`, 69 bytes, `%PDF-1.4` |
| Plain web link | `external-url`, `expiresIn: null` |
| A course the student is not enrolled in | `forbidden` |
| `Accept-Language: en` | English title returned |

## 3.5 Also downloadable

Personal documents are generated on demand and return base64 bytes in the JSON
(no stored object exists to sign):

```
POST /api/mobile/v1/documents/transcript
POST /api/mobile/v1/documents/invoices/{invoiceId}
POST /api/mobile/v1/documents/receipts/{receiptId}
→ { "filename": "…pdf", "contentType": "application/pdf", "base64": "…" }
```

Decode, write to app storage, open. Do not keep these files in a shared or
world-readable location — they carry personal academic and financial data.
