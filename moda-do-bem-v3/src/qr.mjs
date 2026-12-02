const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const dimension = 21;
function product(a,b) {
  let value = 0;
  while (b) {
    if (b & 1) value ^= a;
    a = (a << 1) ^ ((a >> 7) * 0x11d);
    b >>= 1;
  }
  return value;
}
function payload(value) {
  if (value.length > 25 || [...value].some(char => !alphabet.includes(char))) throw new Error('Protocolo incompatível com o QR Code.');
  const bits = [];
  const append = (number, width) => {
    for (let i = width - 1; i >= 0; i--) bits.push((number >> i) & 1);
  };
  append(2,4);
  append(value.length,9);
  for (let i = 0; i < value.length; i += 2) {
    const first = alphabet.indexOf(value[i]);
    append(i + 1 < value.length ? first * 45 + alphabet.indexOf(value[i+1]) : first, i + 1 < value.length ? 11 : 6);
  }
  append(0,Math.min(4,152-bits.length));
  while (bits.length % 8) bits.push(0);
  for (let i = 0; bits.length < 152; i++) append(i % 2 ? 17 : 236,8);
  const generator = [127,122,154,164,11,68,117];
  const parity = new Array(7).fill(0);
  for (let i = 0; i < 152; i += 8) {
    const byte = bits.slice(i,i+8).reduce((a,b) => a*2+b,0);
    const factor = byte ^ parity.shift();
    parity.push(0);
    for (let j = 0; j < 7; j++) parity[j] ^= product(factor,generator[j]);
  }
  for (const byte of parity) append(byte,8);
  return bits;
}
export function qrMatrix(value) {
  const bits=payload(value);
  const matrix=Array.from({ length:dimension },() => new Array(dimension).fill(null));
  const set=(x,y,on) => { if (x>=0 && y>=0 && x<dimension && y<dimension) matrix[y][x]=+on; };
  for (const [x,y] of [[3,3],[17,3],[3,17]]) {
    for (let dy=-4;dy<=4;dy++) for (let dx=-4;dx<=4;dx++) {
      const distance=Math.max(Math.abs(dx),Math.abs(dy));
      set(x+dx,y+dy,distance!==2 && distance!==4);
    }
  }
  for (let i=8;i<13;i++) { set(i,6,i%2===0); set(6,i,i%2===0); }
  const format = i => (0x77c4 >> i) & 1;
  for (let i=0;i<=5;i++) set(8,i,format(i));
  set(8,7,format(6)); set(8,8,format(7)); set(7,8,format(8));
  for (let i=9;i<15;i++) set(14-i,8,format(i));
  for (let i=0;i<8;i++) set(20-i,8,format(i));
  for (let i=8;i<15;i++) set(8,6+i,format(i));
  set(8,13,1);
  let position=0;
  for (let right=20;right>0;right-=2) {
    if (right===6) right=5;
    for (let vertical=0;vertical<dimension;vertical++) {
      const y=((right+1)&2)===0 ? 20-vertical : vertical;
      for (let offset=0;offset<2;offset++) {
        const x=right-offset;
        if (matrix[y][x]===null) set(x,y,bits[position++] ^ +((x+y)%2===0));
      }
    }
  }
  if (position!==bits.length) throw new Error('Tamanho inesperado do QR Code.');
  return matrix;
}
export function qrSvg(value) {
  const path=qrMatrix(value).flatMap((row,y) => row.map((on,x) => on ? 'M'+(x+4)+' '+(y+4)+'h1v1h-1z' : '')).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" shape-rendering="crispEdges"><path fill="white" d="M0 0h29v29H0z"/><path d="'+path+'"/></svg>';
}

