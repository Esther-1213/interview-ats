#!/bin/bash
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js가 필요해요. https://nodejs.org 에서 설치한 뒤 다시 열어 주세요."; read -r; exit 1; }
read -r -s -p "Claude API 키를 붙여 넣고 Enter (화면에 보이지 않아요. AI 없이 쓰려면 그냥 Enter): " ANTHROPIC_API_KEY; echo
export ANTHROPIC_API_KEY
(sleep 1; open "http://localhost:8080" 2>/dev/null) &
node server.js
