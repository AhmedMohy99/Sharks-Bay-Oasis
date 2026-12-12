#!/bin/bash
# usage: dl.sh urls.txt  — downloads old-site originals preserving path
LIST="$(realpath "$1")"; cd "$(dirname "$0")/../raw/old-site"
xargs -P 8 -I{} sh -c 'f="images{}"; [ -s "$f" ] && exit 0; mkdir -p "$(dirname "$f")"; curl -s -m 300 --retry 2 -A "Mozilla/5.0" -o "$f" -w "%{http_code} %{size_download} {}\n" "https://www.sharksbayoasis.com{}"' < "$LIST"
