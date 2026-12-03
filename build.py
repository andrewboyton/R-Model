"""Wrap the bundle as (1) the claude.ai artifact page and (2) the self-hosted site page."""
import os
here = os.path.dirname(os.path.abspath(__file__))
js = open(os.path.join(here, 'out.js'), encoding='utf-8').read().replace('</script', '<\\/script')
STYLE = '''<style>
:root { color-scheme: dark; --bg: #08090d; --fg: #e8e9ee; }
html, body { height: 100%; margin: 0; background: var(--bg); color: var(--fg); overflow: hidden; }
#root { height: 100%; }
</style>'''
artifact = '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>R-Model 2026 Model</title>\n' + STYLE + '\n<div id="root"></div>\n<script>' + js + '</script>\n'
open(os.path.join(here, 'r-model-relational-field.html'), 'w', encoding='utf-8').write(artifact)
site = '''<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="The R-Model explorer: an interactive 3D model and the 2019 2D diagram of Self/Us, Other(s) and the Relationship between them. The Relationship Lab, Andrew Boyton.">
<meta name="theme-color" content="#08090d">
<title>R-Model · The Relationship Lab</title>
''' + STYLE + '''
</head>
<body>
<div id="root"></div>
<script>''' + js + '''</script>
</body>
</html>
'''
os.makedirs(os.path.join(here, 'site'), exist_ok=True)
open(os.path.join(here, 'site', 'index.html'), 'w', encoding='utf-8').write(site)
print(len(artifact), len(site))
