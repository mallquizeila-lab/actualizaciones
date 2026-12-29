#!/bin/bash
# Compone el Video 1 «Tu colegio merece avanzar»: escenas+voz -> concat -> música+SFX+subtítulos
set -e
cd "$(dirname "$0")"; B="$(pwd)"
SP=/tmp/claude-0/-home-user-actualizaciones/f023ef28-9f89-5653-bf2f-bfe5d4a70998/scratchpad
FR="$SP/v1frames"

echo "[1/3] escenas…"
for s in s1 s2 s3 s4 s5 s6; do
  ffmpeg -v error -y -framerate 30 -start_number 0 -i "$FR/${s}_%04d.jpg" -i "audio/${s}.mp3" \
    -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest "out/${s}.mp4"
done

echo "[2/3] concat…"
printf "file '%s'\n" "$B/out/s1.mp4" "$B/out/s2.mp4" "$B/out/s3.mp4" "$B/out/s4.mp4" "$B/out/s5.mp4" "$B/out/s6.mp4" > "$SP/v1scenes.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$SP/v1scenes.txt" -c copy out/_voz.mp4

echo "[3/3] música + SFX + subtítulos…"
ffmpeg -v error -y -i out/_voz.mp4 -i audio/musica.wav \
  -i audio/sfx/pop.wav -i audio/sfx/pop.wav -i audio/sfx/pop.wav -i audio/sfx/pop.wav \
  -i audio/sfx/pop.wav -i audio/sfx/pop.wav -i audio/sfx/pop.wav -i audio/sfx/pop.wav -i audio/sfx/pop.wav \
  -i audio/sfx/ding1.wav -i audio/sfx/ding2.wav \
  -filter_complex "\
   [1:a]volume=0.13[m]; \
   [2:a]adelay=7400:all=1,volume=0.38[p1];  [3:a]adelay=7900:all=1,volume=0.38[p2]; \
   [4:a]adelay=8400:all=1,volume=0.38[p3];  [5:a]adelay=8900:all=1,volume=0.38[p4]; \
   [6:a]adelay=30800:all=1,volume=0.36[p5]; [7:a]adelay=31250:all=1,volume=0.36[p6]; \
   [8:a]adelay=31700:all=1,volume=0.36[p7]; [9:a]adelay=32150:all=1,volume=0.36[p8]; \
   [10:a]adelay=32600:all=1,volume=0.36[p9]; \
   [11:a]adelay=42000:all=1,volume=0.5[d1]; [12:a]adelay=42150:all=1,volume=0.45[d2]; \
   [0:a][m][p1][p2][p3][p4][p5][p6][p7][p8][p9][d1][d2]amix=inputs=13:duration=first:normalize=0[a]; \
   [0:v]subtitles=subs.ass[vid]" \
  -map "[vid]" -map "[a]" -c:v libx264 -pix_fmt yuv420p -crf 20 -preset medium -c:a aac -b:a 160k \
  out/ProfeTok_Tu_colegio_merece_avanzar_9x16.mp4

echo "LISTO -> out/ProfeTok_Tu_colegio_merece_avanzar_9x16.mp4"
ffprobe -v error -show_entries format=duration -of csv=p=0 out/ProfeTok_Tu_colegio_merece_avanzar_9x16.mp4
