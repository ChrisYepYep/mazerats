// Copies the cue WAVs to enc2/, wrapping the two loop beds: last P s + whole loop + first P s.
const fs=require('fs');const SRC='C:/Users/cjboy/Documents/MazeRatsWebsite/assets/quiz-audio/';const P=0.15;
for(const f of fs.readdirSync(SRC).filter(f=>f.endsWith('.wav'))){
  const b=fs.readFileSync(SRC+f);
  if(!/^(question|suspense)\.wav$/.test(f)){fs.writeFileSync('enc2/'+f,b);continue;}
  let p=12,fmt,ds,dl;while(p<b.length){const id=b.toString('ascii',p,p+4),sz=b.readUInt32LE(p+4);if(id==='fmt ')fmt={ch:b.readUInt16LE(p+10),sr:b.readUInt32LE(p+12),bits:b.readUInt16LE(p+22)};if(id==='data'){ds=p+8;dl=sz;}p+=8+sz+(sz&1);}
  const fr=fmt.ch*fmt.bits/8,data=b.subarray(ds,ds+dl),n=dl/fr,k=Math.round(P*fmt.sr);
  const body=Buffer.concat([data.subarray((n-k)*fr),data,data.subarray(0,k*fr)]);
  const h=Buffer.alloc(44);h.write('RIFF',0);h.writeUInt32LE(36+body.length,4);h.write('WAVE',8);h.write('fmt ',12);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(fmt.ch,22);h.writeUInt32LE(fmt.sr,24);h.writeUInt32LE(fmt.sr*fr,28);h.writeUInt16LE(fr,32);h.writeUInt16LE(fmt.bits,34);h.write('data',36);h.writeUInt32LE(body.length,40);
  fs.writeFileSync('enc2/'+f,Buffer.concat([h,body]));console.log(f,'loop',n,'samples, wrapped with',k,'each side');}
