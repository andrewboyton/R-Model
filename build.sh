set -e
cd "$(dirname "$0")"
npx esbuild src/main.jsx --bundle --format=iife --minify --outfile=out.js --loader:.jsx=jsx --define:process.env.NODE_ENV='"production"' --log-level=warning
python3 build.py
