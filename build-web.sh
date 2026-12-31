# claude.ai 밖(GitHub Pages)에서 쓰는 버전: site/ 에 온라인 방 모듈만 더함
rm -rf docs && cp -r site docs && cp web-room.js docs/room.js
python3 - <<'P'
p='docs/index.html';s=open(p).read();a='<script src="engine.js"></script>';assert s.count(a)==1
s=s.replace(a,'<script src="room.js"></script>\n'+a)
s=s.replace('<meta name="viewport"','<meta property="og:title" content="마법사의 체스">\n<meta property="og:description" content="잡힌 기물은 그 자리에서 부서집니다. 방 코드로 친구와 두는 3D 체스.">\n<meta name="viewport"',1);open(p,'w').write(s)
P
touch docs/.nojekyll
# 새로 올리면 브라우저가 옛 파일을 섞어 쓰지 않도록 내용에 따라 주소를 바꿈
V=$(cat docs/*.js | sha1sum | cut -c1-8)
sed -i -E "s#(src=\"[a-z]+\.js)\"#\1?v=$V\"#g" docs/index.html
sed -i -E "s#(['\"]\./[a-z]+\.js)(['\"])#\1?v=$V\2#g" docs/*.js
