#!/bin/bash
# Dil başına tek bakışta özet: üstte App Store (10), altta Google Play (8)
V=/home/user/StarFoot/store/v2
mkdir -p $V/overview
for l in ${LANGS:-tr en de es fr it pt id ar ja zh}; do
  T=$(mktemp -d)
  montage -label '%t' $V/asc/iphone-6.9/$l-*.png -tile 10x1 -geometry 300x650+8+8 -pointsize 15 -fill '#cfd8f0' -background '#0a1230' $T/a.png
  montage -label '%t' $(for i in 1 2 3 4 5 6 7 8; do echo $V/play/shots/$l-$i.png; done) -tile 10x1 -geometry 300x600+8+8 -pointsize 15 -fill '#cfd8f0' -background '#0a1230' $T/b.png
  convert -background '#0a1230' -fill '#ffcf3f' -font DejaVu-Sans-Bold -pointsize 30 label:"StarFoot store v2 · $l · App Store 1290x2796 (10)" $T/h1.png
  convert -background '#0a1230' -fill '#ffcf3f' -font DejaVu-Sans-Bold -pointsize 30 label:"Google Play 1290x2580 (8)" $T/h2.png
  convert $T/h1.png $T/a.png $T/h2.png $T/b.png -background '#0a1230' -gravity west -splice 20x0 -append -bordercolor '#0a1230' -border 16 +repage -depth 8 -colors 256 PNG8:$V/overview/$l.png
  rm -r $T
done
