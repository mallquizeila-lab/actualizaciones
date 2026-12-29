#!/bin/bash
# Video 2: escenas+voz -> concat -> música ProfeTok (ducking) + SFX + subtítulos
set -e
cd "$(dirname "$0")"; B="$(pwd)"
SP=/tmp/claude-0/-home-user-actualizaciones/f023ef28-9f89-5653-bf2f-bfe5d4a70998/scratchpad
FR="$SP/v2frames"

echo "[1/3] escenas…"
for s in s1 s2 s3 s4 s5 s6; do
  ffmpeg -v error -y -framerate 30 -start_number 0 -i "$FR/${s}_%04d.jpg" -i "audio/${s}.mp3" \
    -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest "out/${s}.mp4"
done

echo "[2/3] concat…"
printf "file '%s'\n" "$B/out/s1.mp4" "$B/out/s2.mp4" "$B/out/s3.mp4" "$B/out/s4.mp4" "$B/out/s5.mp4" "$B/out/s6.mp4" > "$SP/v2scenes.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$SP/v2scenes.txt" -c copy out/_voz.mp4

echo "[3/3] música ProfeTok (ducking) + SFX + subtítulos…"
ffmpeg -v error -y -i out/_voz.mp4 -i audio/musica_profetok.wav \
  -i audio/sfx/whoosh.wav -i audio/sfx/whoosh.wav -i audio/sfx/whoosh.wav -i audio/sfx/whoosh.wav -i audio/sfx/whoosh.wav \
  -i audio/sfx/whoosh.wav -i audio/sfx/whoosh.wav \
  -i audio/sfx/pop.wav -i audio/sfx/pop.wav \
  -i audio/sfx/ding1.wav -i audio/sfx/ding2.wav \
  -filter_complex "\
   [0:a]asplit=2[v0][vsc]; \
   [1:a][vsc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[mduck]; \
   [mduck]volume=0.42[m]; \
   [2:a]adelay=9920:all=1,volume=0.4[t1]; [3:a]adelay=18350:all=1,volume=0.4[t2]; \
   [4:a]adelay=28750:all=1,volume=0.4[t3]; [5:a]adelay=37120:all=1,volume=0.4[t4]; \
   [6:a]adelay=45820:all=1,volume=0.4[t5]; \
   [7:a]adelay=19500:all=1,volume=0.5[c1]; [8:a]adelay=37600:all=1,volume=0.5[c2]; \
   [9:a]adelay=30300:all=1,volume=0.55[p1]; [10:a]adelay=39300:all=1,volume=0.55[p2]; \
   [11:a]adelay=46500:all=1,volume=0.5[d1]; [12:a]adelay=46650:all=1,volume=0.45[d2]; \
   [v0][m][t1][t2][t3][t4][t5][c1][c2][p1][p2][d1][d2]amix=inputs=13:duration=first:normalize=0[a]; \
   [0:v]subtitles=subs.ass[vid]" \
  -map "[vid]" -map "[a]" -c:v libx264 -pix_fmt yuv420p -crf 20 -preset medium -c:a aac -b:a 160k \
  out/Libretin_Fracciones_9x16.mp4

echo "LISTO"; ffprobe -v error -show_entries format=duration -of csv=p=0 out/Libretin_Fracciones_9x16.mp4
