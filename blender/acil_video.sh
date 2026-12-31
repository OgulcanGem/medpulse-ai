#!/bin/sh
# Kareleri web videosuna çevirir. Kullanım: blender/acil_video.sh <kare klasörü> <yol|giris|genis>
set -e; out="$(dirname "$0")/../frontend/public/sahne"; mkdir -p "$out"
v="scale=1536:-2:flags=lanczos,unsharp=5:5:0.55,format=yuv420p"
ffmpeg -v error -y -framerate 24 -i "$1/%04d.jpg" -vf "$v" -c:v libx264 -preset slow -crf 25 -movflags +faststart -an "$out/$2.mp4"
ffmpeg -v error -y -framerate 24 -i "$1/%04d.jpg" -vf "$v" -c:v libvpx-vp9 -b:v 0 -crf 37 -row-mt 1 -cpu-used 3 -an "$out/$2.webm"
ffmpeg -v error -y -i "$1/0000.jpg" -vf "$v" -frames:v 1 -q:v 4 "$out/$2.jpg"
