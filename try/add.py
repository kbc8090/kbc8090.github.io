# Puts try.js into index.html, and lets build.mjs carry it over to the blog. Undo: git checkout index.html build.mjs
import re
js=open('try/try.js').read(); block='<!-- try -->\n<script>\n'+js+'</script>\n<!-- /try -->\n'
s=open('index.html').read(); s=re.sub(r'<!-- try -->[^\0]*?<!-- /try -->\n','',s)
assert s.count('</footer>\n')==1; open('index.html','w').write(s.replace('</footer>\n','</footer>\n'+block))
b=open('build.mjs').read()
if 'const trial' not in b:
    a="const page = ("; assert b.count(a)==1; b=b.replace(a,"const trial = take(/<!-- try -->[^]*?<!-- \\/try -->/); // only on the preview\n\n"+a)
    a="${footer}\n</body>"; assert b.count(a)==1; b=b.replace(a,"${footer}\n${trial}\n</body>")
    open('build.mjs','w').write(b)
