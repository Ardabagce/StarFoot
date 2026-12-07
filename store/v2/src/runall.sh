#!/bin/bash
# tüm diller, 3 paralel
cd "$(dirname "$0")"; mkdir -p logs
LANGS=${LANGS:-"tr en de es fr it pt id ar ja zh"}
printf "%s\n" $LANGS | xargs -P 3 -I{} sh -c 'node cap.js {} "$SCENES" > logs/cap-{}.log 2>&1'
echo ALLDONE
