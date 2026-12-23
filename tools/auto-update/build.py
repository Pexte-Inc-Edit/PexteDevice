# build.py 中身.html 出力.html 設定.json
import sys,json
h=open(sys.argv[1],encoding='utf-8',newline='').read(); c=json.load(open(sys.argv[3])); assert '<\x01' not in h
L=open('loader.js',encoding='utf-8').read().replace('/*CFG*/null',json.dumps(c,ensure_ascii=False)); assert '</script' not in L
e=h.replace('</script','<\x01/script').replace('<!--','<\x01!--')
open(sys.argv[2],'w',encoding='utf-8',newline='').write('<!DOCTYPE html>\n<!-- Created with https://studio.penguinmod.com/PenguinMod-Packager/ -->\n<html>\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">\n  <title>'+c['title']+'</title>\n  <style>html,body{background:#000}</style>\n</head>\n<body><script type="text/plain" id="base">'+e+'</script><script>'+L+'</script></body></html>\n')
