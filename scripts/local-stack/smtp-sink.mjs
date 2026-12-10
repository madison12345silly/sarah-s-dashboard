// Accepts mail from Auth and appends it to a file so invite links can be read locally. Local stack only.
import net from 'node:net';
import fs from 'node:fs';
const out = process.argv[2];
net.createServer((s) => {
  let data = false, buf = '';
  s.write('220 local\r\n');
  s.on('data', (chunk) => {
    for (const line of chunk.toString().split('\r\n')) {
      if (data) { if (line === '.') { data = false; fs.appendFileSync(out, buf + '\n----\n'); buf = ''; s.write('250 ok\r\n'); } else buf += line + '\n'; continue; }
      const cmd = line.slice(0, 4).toUpperCase();
      if (!line) continue;
      if (cmd === 'EHLO' || cmd === 'HELO') s.write('250 local\r\n');
      else if (cmd === 'DATA') { data = true; s.write('354 go\r\n'); }
      else if (cmd === 'QUIT') { s.write('221 bye\r\n'); s.end(); }
      else s.write('250 ok\r\n');
    }
  });
}).listen(2500, '127.0.0.1');
