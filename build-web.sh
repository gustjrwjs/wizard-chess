# claude.ai 밖(GitHub Pages)에서 쓰는 버전: site/ 에 직접 연결 모듈만 더함
rm -rf docs && cp -r site docs && cp web-peer.js docs/peer-room.js && cp node_modules/peerjs/dist/peerjs.min.js docs/ && cp node_modules/peerjs/LICENSE docs/peerjs.LICENSE.txt
python3 - <<'P'
p='docs/index.html';s=open(p).read();a='<script src="engine.js"></script>';assert s.count(a)==1
s=s.replace(a,'<script src="peerjs.min.js"></script>\n<script src="peer-room.js"></script>\n'+a)
s=s.replace('<meta name="viewport"','<meta property="og:title" content="마법사의 체스">\n<meta property="og:description" content="잡힌 기물은 그 자리에서 부서집니다. 방 코드로 친구와 두는 3D 체스.">\n<meta name="viewport"',1);open(p,'w').write(s)
P
touch docs/.nojekyll
