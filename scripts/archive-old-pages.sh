#!/bin/bash
# Archive old-site HTML: fetch-pages.sh list.txt (2 at a time; the old server is slow)
LIST="$(realpath "$1")"; cd "$(dirname "$0")/../raw/old-site/html"
xargs -P 2 -I{} sh -c 'f="$(echo "{}" | sed "s|^/$|/index|; s|/|__|g").html"; [ -s "$f" ] && exit 0; curl -s -m 400 --retry 2 -A "Mozilla/5.0" -o "$f" -w "%{http_code} %{size_download} {}\n" "https://www.sharksbayoasis.com{}"' < "$LIST"
