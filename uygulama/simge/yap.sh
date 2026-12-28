#!/bin/zsh
# simge.svg → cekirdek/icons/icon.icns ve icon.png. Çizim: aradaki kalın çizgiler T harfi, renkler yaş gruplarının rengi.
S=${0:A:h}; T=$(mktemp -d)/simge.iconset; mkdir -p $T
sips -s format png $S/simge.svg --out $T/asil.png > /dev/null
for b in 16 32 128 256 512; do sips -Z $b $T/asil.png --out $T/icon_${b}x${b}.png > /dev/null; sips -Z $((b*2)) $T/asil.png --out $T/icon_${b}x${b}@2x.png > /dev/null; done
rm $T/asil.png; iconutil -c icns $T -o $S/../cekirdek/icons/icon.icns && cp $T/icon_256x256@2x.png $S/../cekirdek/icons/icon.png && ls -la $S/../cekirdek/icons
