#!/usr/bin/env bash
# BUNDLED MODE ONLY (see capacitor.config.ts option B).
#
# The PIU web app is server-rendered (TanStack Start on a Worker); its HTML is
# produced per-request, so you cannot simply copy dist/ into the APK and expect
# /m to render. Bundled mode therefore ships a minimal local index.html whose
# only job is to hand off to the live app once, and to show an Arabic offline
# notice when there is no connection.
#
# Only use this if Google Play rejects the remote-URL shell.
set -euo pipefail

mkdir -p www
cat > www/index.html <<'HTML'
<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>جامعة الشغف — الطالب</title>
    <style>
      html,body{height:100%;margin:0;background:#053069;color:#FAFCFE;
        font-family:system-ui,"Cairo",sans-serif;display:grid;place-items:center;text-align:center}
      p{margin:0 24px;line-height:1.8}
      a{color:#FAFCFE}
    </style>
  </head>
  <body>
    <p id="msg">جارٍ فتح التطبيق…</p>
    <script>
      var TARGET = "https://www.piu-syr.education/m";
      function go() { location.replace(TARGET); }
      if (navigator.onLine) { go(); }
      else {
        document.getElementById("msg").textContent =
          "لا يوجد اتصال بالإنترنت. أعد المحاولة بعد الاتصال.";
        window.addEventListener("online", go);
      }
    </script>
  </body>
</html>
HTML

echo "www/index.html written. Now comment out the server block in capacitor.config.ts and run: npx cap sync android"
