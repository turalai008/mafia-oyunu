#!/bin/zsh -l
# İki dəfə basın: oyun açılır. Bu pəncərə bağlananda oyun dayanır.
cd "${0:A:h}" || exit 1
export PATH="$PATH:$HOME/.local/node/bin:/usr/local/bin:/opt/homebrew/bin"
export PORT="${PORT:-3005}"
url="http://localhost:$PORT"
stop() { echo; echo "  $1"; echo; read -k 1 "?  Bağlamaq üçün istənilən düyməni basın."; exit 1; }
alive() { curl -s -m 2 "$url/music" >/dev/null && [[ "$(curl -s -m 2 "$url/health")" == ok ]]; }

if alive; then echo "\n  Oyun artıq işləyir, səhifəni açıram."; open "$url"; exit 0; fi
command -v node >/dev/null || stop "Node.js tapılmadı. https://nodejs.org səhifəsindən LTS versiyasını qurun, sonra yenidən basın."
[[ -d node_modules/ws ]] || npm install --omit=dev || stop "Hazırlıq alınmadı. İnterneti yoxlayıb yenidən basın."

( for i in {1..40}; do sleep 0.25; if alive; then open "$url"; break; fi; done ) &
echo "\n  Oyun açılır. Oynayarkən bu pəncərəni bağlamayın, Mac-ın qapağını da açıq saxlayın."
# caffeinate: oyun açıq olduqca Mac öz-özünə yuxuya getmir
caffeinate -is node server.js; code=$?
(( code == 0 || code > 128 )) || stop "Oyun açılmadı. Yuxarıdakı yazını Claude-a göndərin."
